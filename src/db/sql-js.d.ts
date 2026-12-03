/**
 * The part of the engine's interface this project uses. The package ships no
 * type declarations of its own. Its two builds differ only in how they find
 * their WebAssembly file: one for a browser, one that also runs in Node.
 */
declare module 'sql.js/dist/sql-wasm-browser.js' {
  export type SqlJsValue = string | number | null | Uint8Array;
  export interface SqlJsStatement {
    run(values?: readonly SqlJsValue[]): void;
    free(): boolean;
  }
  export interface SqlJsDatabase {
    run(sql: string, values?: readonly SqlJsValue[]): SqlJsDatabase;
    exec(sql: string): { columns: string[]; values: SqlJsValue[][] }[];
    prepare(sql: string): SqlJsStatement;
    close(): void;
  }
  export interface SqlJsStatic {
    Database: new () => SqlJsDatabase;
  }
  export default function initSqlJs(config?: {
    locateFile?: (file: string) => string;
  }): Promise<SqlJsStatic>;
}

declare module 'sql.js/dist/sql-wasm.js' {
  import type { SqlJsStatic } from 'sql.js/dist/sql-wasm-browser.js';
  export default function initSqlJs(config?: {
    locateFile?: (file: string) => string;
  }): Promise<SqlJsStatic>;
}
