import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  EmbedBuilder
} from 'discord.js';
import { Command } from './command.interface';
import { checkDatabaseConnection } from '../database/connection';

export const pingCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('봇의 응답 속도 및 시스템 상태를 확인합니다.'),

  async execute(interaction: ChatInputCommandInteraction): Promise<void>
  {
    // 디스코드 인터랙션 타임아웃 방지를 위한 deferReply 우선 호출
    await interaction.deferReply();

    const sent = await interaction.fetchReply();
    const roundtripLatency = sent.createdTimestamp - interaction.createdTimestamp;
    const websocketPing = interaction.client.ws.ping;

    const isDbConnected = await checkDatabaseConnection();

    const embed = new EmbedBuilder()
      .setTitle('🏓 퐁! 시스템 상태')
      .setColor(isDbConnected ? 0x2e_cc_71 : 0xe7_4c_3c)
      .addFields(
        {
          name: '📡 디스코드 왕복 지연시간',
          value: `\`${roundtripLatency}ms\``,
          inline: true
        },
        {
          name: '💓 웹소켓 핑',
          value: `\`${websocketPing}ms\``,
          inline: true
        },
        {
          name: '🗄️ MariaDB 연결 상태',
          value: isDbConnected ? '🟢 정상 연결됨' : '🔴 연결 실패',
          inline: true
        }
      )
      .setTimestamp()
      .setFooter({ text: '메이플스토리 챌린저스 길드 관리 봇' });

    await interaction.editReply({ embeds: [embed] });
  }
};
