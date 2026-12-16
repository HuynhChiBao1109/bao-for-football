import { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import type { ServerOptions } from "socket.io";
import * as msgpackParser from "socket.io-msgpack-parser";

/**
 * Socket.IO wire format.
 *
 * - "msgpack" (default): every packet is binary MessagePack
 *   (socket.io-msgpack-parser). The web client must use the same parser
 *   (VITE_SOCKET_WIRE_FORMAT=msgpack, also its default).
 * - "json": the stock Socket.IO text parser.
 *
 * Both formats use WebSocket permessage-deflate. Successive match snapshots are
 * very similar, so the per-connection compression context shrinks them a lot:
 * measured over a full match, ~1.9 KB per tick with msgpack and ~1.5 KB with
 * JSON, against ~86 KB of uncompressed full JSON before.
 *
 * Server and client must agree on the format, or the connection fails.
 */
export type SocketWireFormat = "msgpack" | "json";

export function resolveSocketWireFormat(
  value: string | undefined = process.env.SOCKET_WIRE_FORMAT,
): SocketWireFormat {
  return String(value ?? "")
    .trim()
    .toLowerCase() === "json"
    ? "json"
    : "msgpack";
}

export function getSocketWireOptions(
  format: SocketWireFormat = resolveSocketWireFormat(),
): Partial<ServerOptions> {
  return {
    ...(format === "msgpack" ? { parser: msgpackParser } : {}),
    // Messages under 1 KB (acks, joins) are not worth compressing.
    perMessageDeflate: { threshold: 1024 },
  };
}

/** Applies the wire options at runtime, after .env has been loaded. */
export class SocketWireAdapter extends IoAdapter {
  private readonly wireOptions: Partial<ServerOptions>;

  constructor(app: INestApplicationContext, format: SocketWireFormat = resolveSocketWireFormat()) {
    super(app);
    this.wireOptions = getSocketWireOptions(format);
  }

  createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, { ...options, ...this.wireOptions });
  }
}
