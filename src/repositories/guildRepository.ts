import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { executeQuery } from '../database/connection';

export interface MapleGuildEntity extends RowDataPacket
{
  oguild_id: string;
  guild_name: string;
  world_name: string;
  guild_master_name: string;
  member_count: number;
  last_updated_date: Date;
}

export interface MapleCharacterEntity extends RowDataPacket
{
  ocid: string;
  character_nickname: string;
  level: number;
  character_class: string | null;
  last_updated_date: Date;
}

export interface DiscordGuildSettingEntity extends RowDataPacket
{
  guild_id: string;
  oguild_id: string | null;
  broadcast_channel_id: string | null;
  guild_manage_channel_id: string | null;
  updated_at: Date;
}

export class GuildRepository
{
  // 디스코드 서버 설정 조회
  public async findDiscordGuildSetting(discordGuildId: string): Promise<DiscordGuildSettingEntity | null>
  {
    const sql = 'SELECT * FROM discord_guilds WHERE guild_id = ? LIMIT 1';
    const rows = await executeQuery<DiscordGuildSettingEntity[]>(sql, [discordGuildId]);
    return rows[0] ?? null;
  }

  // 공지 알림이 설정된 모든 디스코드 채널 ID 목록 조회
  public async getAllBroadcastChannelIds(): Promise<string[]>
  {
    const sql = `
      SELECT DISTINCT broadcast_channel_id 
      FROM discord_guilds 
      WHERE broadcast_channel_id IS NOT NULL AND broadcast_channel_id != ''
    `;
    const rows = await executeQuery<(RowDataPacket & { broadcast_channel_id: string })[]>(sql);
    return rows.map((r) => r.broadcast_channel_id);
  }

  // 디스코드 서버 설정 등록 또는 갱신
  public async upsertDiscordGuildSetting(
    discordGuildId: string,
    oguildId: string | null,
    broadcastChannelId: string | null = null,
    guildManageChannelId: string | null = null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO discord_guilds (
        guild_id, oguild_id, broadcast_channel_id, guild_manage_channel_id
      ) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        oguild_id = COALESCE(VALUES(oguild_id), oguild_id),
        broadcast_channel_id = COALESCE(VALUES(broadcast_channel_id), broadcast_channel_id),
        guild_manage_channel_id = COALESCE(VALUES(guild_manage_channel_id), guild_manage_channel_id),
        updated_at = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      discordGuildId,
      oguildId,
      broadcastChannelId,
      guildManageChannelId
    ]);
  }

  // 디스코드 서버의 공지 채널(broadcast_channel_id) 지정 또는 해제(null)
  public async updateBroadcastChannel(
    discordGuildId: string,
    broadcastChannelId: string | null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO discord_guilds (guild_id, broadcast_channel_id)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        broadcast_channel_id = VALUES(broadcast_channel_id),
        updated_at = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [discordGuildId, broadcastChannelId]);
  }

  // 메이플 길드 기본 정보 저장 또는 갱신
  public async upsertMapleGuild(
    oguildId: string,
    guildName: string,
    worldName: string,
    guildMasterName: string,
    memberCount: number
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_guilds (
        oguild_id, guild_name, world_name, guild_master_name, member_count
      ) VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        guild_name = VALUES(guild_name),
        world_name = VALUES(world_name),
        guild_master_name = VALUES(guild_master_name),
        member_count = VALUES(member_count),
        last_updated_date = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      oguildId,
      guildName,
      worldName,
      guildMasterName,
      memberCount
    ]);
  }

  // 길드 소속 캐릭터 OCID 목록 조회
  public async getMemberOcids(oguildId: string): Promise<string[]>
  {
    const sql = 'SELECT ocid FROM maple_guild_members WHERE oguild_id = ?';
    const rows = await executeQuery<(RowDataPacket & { ocid: string })[]>(sql, [oguildId]);
    return rows.map((r) => r.ocid);
  }

  // 캐릭터 기본 정보 저장 또는 갱신
  public async upsertCharacter(
    ocid: string,
    characterNickname: string,
    level: number,
    characterClass: string | null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_characters (
        ocid, character_nickname, level, character_class
      ) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        character_nickname = VALUES(character_nickname),
        level = VALUES(level),
        character_class = COALESCE(VALUES(character_class), character_class),
        last_updated_date = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      ocid,
      characterNickname,
      level,
      characterClass
    ]);
  }
}

export const guildRepository = new GuildRepository();
