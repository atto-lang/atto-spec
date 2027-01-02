# Hosted HTTP proxy operations v1

**Status: proposed additive target for review.** This adds five host operations
to [the HTTP byte response and origin pool](hosted-http-byte-pool-v1.md). They
let Atto source act as a reverse proxy, a forward proxy or a CONNECT tunnel
without turning body bytes into guest values. This document certifies no backend.

Source decides policy: which origin, which headers, who is refused. The runtime
moves bytes. A backend that cannot provide an operation rejects it at compile
time and never approximates it.

## Surface

```atto
import namespace http as client from std.http;

define actor Worker as
  susp receive(ActorMail<String> mail): void {
    val request = http.claim(mail.value);
    val opened = trap! await client.forward(borrow! request, request.method,
      "http://127.0.0.1:18081" + request.target, Array.of(Tuple.of("Via", "1.1 atto")), 1048576);
    if opened.is_err() do
      await request.respond(502, "text/plain", "origin unavailable");
      return;
    fi
    val sent = trap! await request.relay_response((take! opened).unwrap(), 1073741824);
    if sent.is_err() && request.can_respond do
      await request.respond(502, "text/plain", "origin failed");
    fi
    return;
  }
end
```

| Operation | Result |
| --- | --- |
| `client.forward(HttpExchange request, String method, String url, Array<(String,String)> headers, int max_body)` | `HttpResponse`. `request` is borrowed |
| `request.relay_response(HttpResponse response, int max_bytes)` | `void`. `response` is moved |
| `request.relay(int status, String media, HttpBodyStream body, int max_bytes)` | `void`. `body` is moved |
| `request.tunnel(String authority, int idle_ms)` | `void` |
| `http.listen_proxy(host, port, max_connections, max_body, timeout_ms)` | `HttpServer` |

The first four suspend and throw. Use `trap!` to handle a failure as a value.

## `client.forward`

Sends a request to an origin, streaming the inbound body that has not been read.
It uses the same pool, grants and errors as `client.request`.

- Methods are GET, HEAD, POST, PUT, PATCH, DELETE and OPTIONS.
- The runtime copies every inbound end-to-end header in order and keeps duplicates.
  Each entry of `headers` replaces all inbound headers of that name or adds one.
  An empty value removes the name.
- These names are never copied, and `headers` may not contain them: `Host`,
  `Content-Length`, `Transfer-Encoding`, `Connection`, `Keep-Alive`,
  `Proxy-Connection`, `Proxy-Authorization`, `Proxy-Authenticate`, `TE`, `Trailer`,
  `Upgrade` and `Expect`. Names listed by the inbound `Connection` header are not copied.
- An inbound length is kept. An inbound chunked body is sent chunked. No body sends neither.
- An inbound body larger than `max_body` throws a resource error and closes the origin connection.
- There is no retry. Source may repeat a request, and should do so only when it has no body and a safe method.
- If the origin answers before the upload ends, the upload stops and that connection is not reused.

## `relay_response` and `relay`

`relay_response` sends the origin's status, `Content-Type` and end-to-end headers,
with duplicates kept, then its body. A name set earlier with `request.set_header`
replaces the origin's. `relay` sends only the given status and media type, and
headers set with `set_header`; use it when the origin's metadata must not pass.

- One bounded buffer of at most 64 KiB. The origin is not read while a client write is pending.
- A declared origin length is sent as `Content-Length`. Anything else is sent chunked,
  or closed at the end for an HTTP/1.0 client.
- HEAD requests and 204 or 304 responses send no body.
- **Before commit:** the runtime waits for the first body bytes, or the end, before it sends
  the head. A failure until then throws and leaves the exchange respondable, so source can send a 502.
  A declared length above `max_bytes` fails here.
- **After commit:** a truncated origin, a deadline, or an undeclared body that passes `max_bytes`
  closes the client connection without a final chunk or the full length, then throws. The client
  can always tell that the response is incomplete. Neither connection is reused.
- If the client disconnects, the origin connection is closed and the operation throws.

## `tunnel`

Valid only for a CONNECT request; otherwise it throws before commit.

- `authority` is a numeric `IPv4:port`. The runtime checks it against the outbound grants and never
  takes it from the request target by itself.
- It connects first. A refused or failed connection throws before commit.
- On success it sends `200 Connection Established` without framing headers, then any client bytes
  that arrived with the request head.
- Each direction has its own buffer of at most 64 KiB and its own backpressure. The end of one
  direction closes only that direction.
- It returns when both directions have ended. `idle_ms` without a byte in either direction, or a
  reset, closes both and throws. The client connection is never used for HTTP again.

## `http.listen_proxy`

Like `http.listen`, and also admits absolute-form targets and, for CONNECT only,
authority-form targets. `request.target` is the target as received. `http.listen`
keeps rejecting both forms, so an existing server never sees them.

## Scheduling and upgrade

All waiting uses the root scheduler. There is no thread per connection.
Stopping or cancelling the actor closes both sockets.

A relay or tunnel is a suspended `receive`. Under [chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md)
an actor changes code only when no `receive` of the old code is running or suspended,
so transfers in progress finish on the old code and the listener stays open.
A long tunnel therefore delays its actor's upgrade until it ends or the drain limit passes.

## Not covered

TLS, DNS names, HTTP/2, HTTP/3, WebSocket upgrade and response caching.
