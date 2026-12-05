import { ping } from './ping.ts';
import type { Command } from './types.ts';

export const commands: Command[] = [ping];

export const commandsByName = new Map(commands.map((c) => [c.data.name, c]));
