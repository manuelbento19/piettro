use std::convert::Infallible;
use std::error::Error;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use http_body_util::combinators::UnsyncBoxBody;
use http_body_util::{BodyExt, Full, StreamBody};
use hyper::body::{Bytes, Frame, Incoming};
use hyper::header::{HeaderMap, HeaderName, HeaderValue};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio_rustls::TlsAcceptor;
use tokio_rustls::rustls::ServerConfig;
use tokio_rustls::rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};

use super::super::client::crypto_provider;

const TEST_CA: &[u8] = include_bytes!("../fixtures/test_ca.der");
const TEST_LEAF: &[u8] = include_bytes!("../fixtures/test_leaf.der");
const TEST_LEAF_KEY: &[u8] = include_bytes!("../fixtures/test_leaf_key.der");

type BoxError = Box<dyn Error + Send + Sync>;
pub type MockBody = UnsyncBoxBody<Bytes, BoxError>;
type Handler = Box<dyn FnOnce(&CapturedRequest, &str) -> MockResponse + Send>;

pub struct CapturedRequest {
    pub method: String,
    pub uri: String,
    pub headers: HeaderMap,
    pub body: Bytes,
}

impl CapturedRequest {
    pub fn header(&self, name: &str) -> &str {
        self.headers
            .get(name)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
    }
}

pub struct MockResponse {
    status: u16,
    headers: Vec<(String, String)>,
    body: MockBody,
}

impl MockResponse {
    pub fn new(status: u16) -> Self {
        Self {
            status,
            headers: Vec::new(),
            body: full_body(Vec::new()),
        }
    }

    pub fn ok(body: impl Into<String>) -> Self {
        Self::new(200).body(body)
    }

    pub fn header(mut self, name: &str, value: impl Into<String>) -> Self {
        self.headers.push((name.into(), value.into()));
        self
    }

    pub fn body(mut self, body: impl Into<String>) -> Self {
        self.body = full_body(body.into().into_bytes());
        self
    }

    pub fn chunks(mut self, chunks: &[&str]) -> Self {
        let frames = chunks
            .iter()
            .map(|chunk| Frame::data(Bytes::copy_from_slice(chunk.as_bytes())))
            .collect::<Vec<_>>();
        let stream = futures_util::stream::iter(frames.into_iter().map(Ok::<_, BoxError>));
        self.body = UnsyncBoxBody::new(StreamBody::new(stream));
        self
    }
}

impl From<MockResponse> for Response<MockBody> {
    fn from(value: MockResponse) -> Self {
        let mut response = Response::new(value.body);
        *response.status_mut() = StatusCode::from_u16(value.status).expect("mock status");
        for (name, value) in value.headers {
            response.headers_mut().insert(
                HeaderName::from_bytes(name.as_bytes()).expect("mock header name"),
                HeaderValue::from_str(&value).expect("mock header value"),
            );
        }
        response
    }
}

fn full_body(data: impl Into<Bytes>) -> MockBody {
    UnsyncBoxBody::new(Full::new(data.into()).map_err(|never| -> BoxError { match never {} }))
}

pub fn spawn_mock(
    tls: bool,
    handler: impl FnOnce(&CapturedRequest, &str) -> MockResponse + Send + 'static,
) -> (String, Receiver<CapturedRequest>) {
    spawn_upstream(tls, Box::new(handler), false)
}

pub fn spawn_websocket_upstream(tls: bool) -> (String, Receiver<CapturedRequest>) {
    spawn_upstream(
        tls,
        Box::new(|_, _| {
            MockResponse::new(101)
                .header("connection", "Upgrade")
                .header("upgrade", "websocket")
        }),
        true,
    )
}

fn spawn_upstream(
    tls: bool,
    handler: Handler,
    websocket: bool,
) -> (String, Receiver<CapturedRequest>) {
    let (authority, listener) = bind_upstream(tls);
    let (tx, rx) = mpsc::channel();
    let handler = Arc::new(Mutex::new(Some(handler)));
    let service_authority = authority.clone();
    let (task_tx, task_rx) = mpsc::channel();
    thread::spawn(move || {
        upstream_runtime().block_on(async move {
            let listener = tokio::net::TcpListener::from_std(listener).expect("tokio listener");
            let stream = accept_upstream(tls, listener).await;
            let service = service_fn(move |mut request: Request<Incoming>| {
                let handler = Arc::clone(&handler);
                let tx = tx.clone();
                let authority = service_authority.clone();
                let task_tx = task_tx.clone();
                async move {
                    let upgrade = websocket.then(|| hyper::upgrade::on(&mut request));
                    let captured = capture(request).await;
                    if let Some(upgrade) = upgrade {
                        let task = tokio::spawn(async move {
                            let upgraded = upgrade.await.expect("upstream websocket upgrade");
                            let mut io = TokioIo::new(upgraded);
                            let mut payload = [0u8; 4];
                            io.read_exact(&mut payload)
                                .await
                                .expect("read websocket payload");
                            io.write_all(&payload)
                                .await
                                .expect("echo websocket payload");
                            io.shutdown().await.expect("shutdown websocket payload");
                        });
                        task_tx.send(task).expect("send websocket task");
                    }
                    let response = handler
                        .lock()
                        .expect("mock handler lock")
                        .take()
                        .expect("single mock request")(
                        &captured, &authority
                    );
                    tx.send(captured).expect("send captured request");
                    Ok::<_, Infallible>(response.into())
                }
            });
            http1::Builder::new()
                .serve_connection(TokioIo::new(stream), service)
                .with_upgrades()
                .await
                .expect("mock upstream connection");
            if let Ok(task) = task_rx.try_recv() {
                task.await.expect("websocket echo task");
            }
        });
    });
    (authority, rx)
}

async fn capture(request: Request<Incoming>) -> CapturedRequest {
    let (parts, body) = request.into_parts();
    let body = body
        .collect()
        .await
        .expect("collect request body")
        .to_bytes();
    CapturedRequest {
        method: parts.method.to_string(),
        uri: parts.uri.to_string(),
        headers: parts.headers,
        body,
    }
}

trait TestStream: AsyncRead + AsyncWrite + Unpin + Send {}
impl<T: AsyncRead + AsyncWrite + Unpin + Send> TestStream for T {}

fn bind_upstream(tls: bool) -> (String, TcpListener) {
    let listener = TcpListener::bind(("127.0.0.1", 0)).expect("bind mock upstream");
    listener
        .set_nonblocking(true)
        .expect("nonblocking listener");
    let host = if tls { "localhost" } else { "127.0.0.1" };
    let authority = format!(
        "{host}:{}",
        listener.local_addr().expect("upstream address").port()
    );
    (authority, listener)
}

fn upstream_runtime() -> tokio::runtime::Runtime {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("build upstream runtime")
}

async fn accept_upstream(tls: bool, listener: tokio::net::TcpListener) -> Box<dyn TestStream> {
    let (stream, _) = listener.accept().await.expect("accept upstream connection");
    if tls {
        Box::new(
            TlsAcceptor::from(Arc::new(server_tls_config()))
                .accept(stream)
                .await
                .expect("upstream tls handshake"),
        )
    } else {
        Box::new(stream)
    }
}

fn server_tls_config() -> ServerConfig {
    let certs = vec![CertificateDer::from(TEST_LEAF.to_vec())];
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(TEST_LEAF_KEY.to_vec()));
    ServerConfig::builder_with_provider(crypto_provider())
        .with_safe_default_protocol_versions()
        .expect("server protocol versions")
        .with_no_client_auth()
        .with_single_cert(certs, key)
        .expect("server certificate")
}

pub fn test_tls_root() -> Vec<u8> {
    TEST_CA.to_vec()
}

pub fn authority_from_url(url: &str) -> &str {
    url.strip_prefix("http://")
        .expect("http url")
        .split(['/', '?', '#'])
        .next()
        .expect("url authority")
}

pub fn send_request(url: &str, request: &str) -> String {
    let mut stream = TcpStream::connect(authority_from_url(url)).expect("connect proxy");
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .expect("set timeout");
    stream
        .write_all(request.as_bytes())
        .expect("write proxy request");
    stream.flush().expect("flush proxy request");
    let mut response = Vec::new();
    stream
        .read_to_end(&mut response)
        .expect("read proxy response");
    String::from_utf8(response).expect("utf8 proxy response")
}

pub fn recv<T>(rx: &Receiver<T>) -> T {
    rx.recv_timeout(Duration::from_secs(5))
        .expect("captured upstream message")
}
