import * as msgpackParser from 'socket.io-msgpack-parser';
import type { ManagerOptions, SocketOptions } from 'socket.io-client';

/**
 * Socket.IO wire format. It must match the server's SOCKET_WIRE_FORMAT:
 * - "msgpack" (default): binary MessagePack packets (socket.io-msgpack-parser)
 * - "json": the stock Socket.IO text parser
 * Compression (permessage-deflate) is negotiated by the browser automatically.
 */
export type SocketWireFormat = 'msgpack' | 'json';

export const SOCKET_WIRE_FORMAT: SocketWireFormat =
  String(import.meta.env.VITE_SOCKET_WIRE_FORMAT ?? '')
    .trim()
    .toLowerCase() === 'json'
    ? 'json'
    : 'msgpack';

export const SOCKET_WIRE_OPTIONS: Partial<ManagerOptions & SocketOptions> =
  SOCKET_WIRE_FORMAT === 'msgpack' ? { parser: msgpackParser } : {};
