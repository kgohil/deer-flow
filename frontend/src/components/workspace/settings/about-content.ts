/**
 * About page markdown. Inlined to avoid raw-loader dependency
 * (Turbopack cannot resolve raw-loader for .md imports).
 */
import { APP_VERSION } from "@/version";

export const aboutMarkdown = `# About Vexton ${APP_VERSION}

Vexton is an agent workspace. It runs sub-agents, memory, skills and tools in a sandbox to research, code and create for you.

## License

Vexton includes open-source software distributed under the **MIT License**.
`;
