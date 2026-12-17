import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import { HttpException } from "@nestjs/common";
import type { Socket } from "socket.io";
import { AuthUser } from "../auth/types";
import { ESocketEvent } from "../socket/enums";
import { MatchCommandRejectedException, MatchService } from "./match.service";

type MatchCommandMessage = {
  matchId?: number | string;
  type?: unknown;
  payload?: unknown;
};

/**
 * plan.md 2.1: coach commands over the socket. Shares the Socket.IO server
 * (and its auth middleware) with SocketGateway; the client gets the result in
 * the ack, like the POST /matches/:id/commands response.
 */
@WebSocketGateway({
  cors: {
    origin: "*",
  },
})
export class MatchGateway {
  constructor(private readonly matchService: MatchService) {}

  @SubscribeMessage(ESocketEvent.MATCH_COMMAND)
  async handleCommand(@MessageBody() data: MatchCommandMessage, @ConnectedSocket() client: Socket) {
    const user = client.data?.claims as AuthUser | undefined;
    const matchId = Number(data?.matchId);
    if (!user) {
      return { ok: false, reason: "unauthorized", message: "Missing auth" };
    }
    if (!Number.isInteger(matchId) || matchId <= 0) {
      return { ok: false, reason: "match_not_found", message: "matchId is required" };
    }

    try {
      const receipt = await this.matchService.submitCommand(matchId, user, {
        type: data?.type,
        payload: data?.payload,
      });
      return { ok: true, ...receipt };
    } catch (error) {
      if (error instanceof MatchCommandRejectedException) {
        return { ok: false, ...error.rejection };
      }
      return {
        ok: false,
        reason: "error",
        message: error instanceof HttpException ? error.message : "Command failed",
      };
    }
  }
}
