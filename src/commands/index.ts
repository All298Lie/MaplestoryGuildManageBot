import { Collection } from 'discord.js';
import { Command } from './command.interface';
import { pingCommand } from './ping';
import { setNoticeChannelCommand } from './setNoticeChannel';
import { setGuildCommand } from './setGuild';
import { setGuildManageChannelCommand } from './setGuildManageChannel';
import { refreshGuildCommand } from './refreshGuild';
import { characterExpCommand } from './characterExp';

export const commands: Command[] = [
  pingCommand,
  setNoticeChannelCommand,
  setGuildCommand,
  setGuildManageChannelCommand,
  refreshGuildCommand,
  characterExpCommand
];

export const commandCollection = new Collection<string, Command>();

for (const command of commands)
{
  commandCollection.set(command.data.name, command);
}
