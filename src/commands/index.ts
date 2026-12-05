import { accountsCommand } from './accounts.ts';
import { leaderboard } from './leaderboard.ts';
import { link } from './link.ts';
import { main } from './main.ts';
import { ping } from './ping.ts';
import { recap } from './recap.ts';
import type { Command } from './types.ts';
import { unlink } from './unlink.ts';

export const commands: Command[] = [ping, link, unlink, accountsCommand, main, leaderboard, recap];

export const commandsByName = new Map(commands.map((c) => [c.data.name, c]));
