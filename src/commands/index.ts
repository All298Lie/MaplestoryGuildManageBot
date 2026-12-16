import { Collection } from 'discord.js';
import { Command } from './command.interface';
import { pingCommand } from './ping';

export const commands: Command[] = [
  pingCommand
];

export const commandCollection = new Collection<string, Command>();

for (const command of commands)
{
  commandCollection.set(command.data.name, command);
}
