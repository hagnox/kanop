#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
import { main } from './main.js';
import { nodeRuntime } from './runtime.js';

process.exitCode = await main(nodeRuntime(), process.argv.slice(2));
