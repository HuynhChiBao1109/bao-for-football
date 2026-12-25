import { BadRequestException, Injectable } from "@nestjs/common";
import { GachaRepository, GachaRollResult } from "./gacha.repository";
import { SQUAD_FULL_MESSAGE } from "../team/squad-groups";
import { GachaServiceInterface } from "./interfaces/gacha-service.interface";

@Injectable()
export class GachaService implements GachaServiceInterface {
  constructor(private readonly repository: GachaRepository) {}

  async getProgress(userId: number, bannerCode: string) {
    return this.repository.getProgress(userId, bannerCode);
  }

  async getActiveBanners() {
    return this.repository.getActiveBanners();
  }

  async roll(userId: number, bannerCode: string): Promise<GachaRollResult> {
    if (!userId) {
      throw new BadRequestException("userId is required");
    }
    if (!bannerCode) {
      throw new BadRequestException("bannerCode is required");
    }

    const progress = await this.repository.getProgress(userId, bannerCode);
    const totalRolls = progress.totalRolls + 1;
    const rollsSinceLastSpecial = progress.rollsSinceLastSpecial + 1;
    const pityTriggered = rollsSinceLastSpecial >= 80;
    const isSpecial = pityTriggered || Math.random() < 0.1;
    const rarity = isSpecial ? "SSR" : "R";
    const playerPool = await this.repository.getBannerPlayers(bannerCode);
    if (!playerPool.length) {
      throw new BadRequestException("banner not found");
    }
    const selectedPlayer = playerPool[Math.floor(Math.random() * playerPool.length)] ?? {
      id: 0,
      name: "Unknown",
      imageUrl: "",
      season: "normal",
      playStyle: null,
      playStyleName: null,
    };

    const costDeducted = 360000;
    const signed = await this.repository.signPlayer(userId, selectedPlayer.id, costDeducted);
    if (signed === "insufficient_budget") {
      throw new BadRequestException("insufficient budget");
    }
    if (signed === "squad_full") {
      throw new BadRequestException(SQUAD_FULL_MESSAGE);
    }

    await this.repository.roll(userId, bannerCode, {
      rarity,
      isPityTriggered: pityTriggered,
      totalRolls,
      rollsSinceLastSpecial: isSpecial ? 0 : rollsSinceLastSpecial,
      playerId: selectedPlayer.id,
      playerName: selectedPlayer.name,
      playerImageUrl: selectedPlayer.imageUrl,
      costDeducted,
    });

    return {
      userId,
      bannerCode,
      rarity,
      season: selectedPlayer.season,
      isSpecial,
      isPityTriggered: pityTriggered,
      totalRolls,
      rollsSinceLastSpecial: isSpecial ? 0 : rollsSinceLastSpecial,
      nextRollGuaranteedHint: rollsSinceLastSpecial >= 70,
      playerId: selectedPlayer.id,
      playerName: selectedPlayer.name,
      playerImageUrl: selectedPlayer.imageUrl,
      playStyle: selectedPlayer.playStyle,
      playStyleName: selectedPlayer.playStyleName,
      costDeducted,
    };
  }
}
