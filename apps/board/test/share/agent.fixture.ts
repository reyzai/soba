import type { CallToolResult, Tool } from '@modelcontextprotocol/client';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { execPath } from 'node:process';
import { z } from 'zod';

import type { Workspace } from './share-command.fixture.ts';

const REPOSITORY = path.resolve(import.meta.dirname, '../../../..');
const MCP_COMMAND = path.join(REPOSITORY, 'apps/board/share/mcp.ts');

const SERVER = z.object({ args: z.array(z.string()), command: z.string() });
const SERVERS = z.object({ soba: SERVER });
const PLUGIN = z.object({ mcpServers: SERVERS });

interface ServerCommand {
  readonly args: string[];
  readonly command: string;
  readonly env: Record<string, string>;
}

type ToolInput = Readonly<Record<string, z.core.util.JSONType>>;

// A coding agent that a person started in a workspace. It is a real client of the protocol.
export class Agent {
  readonly #client: Client;
  #log = '';

  private constructor(client: Client) {
    this.#client = client;
  }

  // Without a port, the agent looks for the board itself.
  public static async start(workspace: Workspace, port?: number): Promise<Agent> {
    return Agent.#connect(workspace, {
      args: [MCP_COMMAND],
      command: execPath,
      env:
        port === undefined
          ? workspace.environment
          : { ...workspace.environment, SOBA_PORT: String(port) },
    });
  }

  // Starts the server as an agent does that has this repository as a plugin.
  public static async startPlugin(
    workspace: Workspace,
    manifest: string,
    env: Record<string, string>,
  ): Promise<Agent> {
    const plugin = await readFile(path.join(REPOSITORY, manifest), 'utf-8');
    const { args, command } = PLUGIN.parse(JSON.parse(plugin)).mcpServers.soba;

    return Agent.#connect(workspace, {
      args: args.map((argument) =>
        argument.replace(/\$\{(?:CLAUDE_)?PLUGIN_ROOT\}/u, () => REPOSITORY),
      ),
      command,
      env,
    });
  }

  static async #connect(workspace: Workspace, command: ServerCommand): Promise<Agent> {
    const client = new Client({ name: 'test-agent', version: '0.0.0' });

    const agent = new Agent(client);

    const transport = new StdioClientTransport({
      ...command,
      cwd: workspace.toPath('.'),
      stderr: 'pipe',
    });

    transport.stderr?.on('data', (chunk) => {
      agent.#log += String(chunk);
    });

    await client.connect(transport);

    return agent;
  }

  // What the server wrote for the person, beside its answers.
  public get log(): string {
    return this.#log;
  }

  public get instructions(): string | undefined {
    return this.#client.getInstructions();
  }

  public async listTools(): Promise<readonly Tool[]> {
    const { tools } = await this.#client.listTools();

    return tools;
  }

  public async callTool(name: string, input: ToolInput = {}): Promise<CallToolResult> {
    return this.#client.callTool({ arguments: input, name });
  }

  public async readJson(name: string, input?: ToolInput): Promise<z.core.util.JSONType> {
    const { content, isError } = await this.callTool(name, input);
    const text = this.#readText(content);

    if (isError === true) {
      throw new Error(text);
    }

    return z.json().parse(JSON.parse(text));
  }

  public async readFailure(name: string, input?: ToolInput): Promise<string> {
    const { content, isError } = await this.callTool(name, input);

    return isError === true ? this.#readText(content) : 'The tool did not fail.';
  }

  public async stop(): Promise<void> {
    await this.#client.close();
  }

  #readText([first]: CallToolResult['content']): string {
    return first?.type === 'text' ? first.text : '';
  }
}
