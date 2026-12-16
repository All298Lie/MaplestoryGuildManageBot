import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { executeQuery } from '../database/connection';

export interface GuildMemberEntity extends RowDataPacket
{
  character_name: string;
  ocid: string | null;
  discord_user_id: string | null;
  character_class: string | null;
  character_level: number;
  guild_role: string;
  is_active: boolean;
  joined_at: Date;
  updated_at: Date;
}

export class GuildRepository
{
  public async findMemberByName(characterName: string): Promise<GuildMemberEntity | null>
  {
    const sql = 'SELECT * FROM guild_members WHERE character_name = ? LIMIT 1';
    const rows = await executeQuery<GuildMemberEntity[]>(sql, [characterName]);
    return rows[0] ?? null;
  }

  public async findMemberByDiscordId(discordUserId: string): Promise<GuildMemberEntity | null>
  {
    const sql = 'SELECT * FROM guild_members WHERE discord_user_id = ? AND is_active = TRUE LIMIT 1';
    const rows = await executeQuery<GuildMemberEntity[]>(sql, [discordUserId]);
    return rows[0] ?? null;
  }

  public async upsertMember(
    characterName: string,
    ocid: string | null,
    discordUserId: string | null,
    characterClass: string | null,
    characterLevel: number,
    guildRole = '길드원'
  ): Promise<void>
  {
    const sql = `
      INSERT INTO guild_members (
        character_name, ocid, discord_user_id, character_class, character_level, guild_role, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, TRUE)
      ON DUPLICATE KEY UPDATE
        ocid = COALESCE(VALUES(ocid), ocid),
        discord_user_id = COALESCE(VALUES(discord_user_id), discord_user_id),
        character_class = COALESCE(VALUES(character_class), character_class),
        character_level = VALUES(character_level),
        guild_role = VALUES(guild_role),
        is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    `;

    await executeQuery<ResultSetHeader>(sql, [
      characterName,
      ocid,
      discordUserId,
      characterClass,
      characterLevel,
      guildRole
    ]);
  }
}

export const guildRepository = new GuildRepository();
