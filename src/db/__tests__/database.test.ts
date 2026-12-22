import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Delegating factories: the real jest.fn handles live in this file's scope,
// so each test can program them and assertions stay observable across
// jest.resetModules(). Mocks are module-scoped and cannot leak to other files.
const mockOpenDatabaseSync = jest.fn();
const mockRunMigrations = jest.fn();

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: (name: string) => mockOpenDatabaseSync(name),
}));
jest.mock('@/db/migrations', () => ({
  runMigrations: (db: unknown) => mockRunMigrations(db),
}));

function fakeDb() {
  return { execSync: jest.fn(), closeSync: jest.fn() };
}

/** Fresh copy of the module under test, so `database` starts uncached. */
function importGetDatabase() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- needed to re-import after jest.resetModules()
  return require('@/db/database') as typeof import('@/db/database');
}

beforeEach(() => {
  jest.resetModules();
  mockOpenDatabaseSync.mockReset();
  mockRunMigrations.mockReset();
});

describe('getDatabase', () => {
  it('opens, migrates and caches the connection; later calls reuse it', () => {
    const db = fakeDb();
    mockOpenDatabaseSync.mockReturnValue(db);
    const { getDatabase } = importGetDatabase();

    expect(getDatabase()).toBe(db);
    expect(getDatabase()).toBe(db);
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(1);
    expect(mockOpenDatabaseSync).toHaveBeenCalledWith('motorcare.db');
    expect(db.execSync).toHaveBeenCalledTimes(1);
    expect(db.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    expect(mockRunMigrations).toHaveBeenCalledTimes(1);
    expect(mockRunMigrations).toHaveBeenCalledWith(db);
    expect(db.execSync.mock.invocationCallOrder[0]).toBeLessThan(
      mockRunMigrations.mock.invocationCallOrder[0],
    );
    expect(db.closeSync).not.toHaveBeenCalled();
  });

  it('closes the connection and does not cache it when migrations fail', () => {
    const failed = fakeDb();
    mockOpenDatabaseSync.mockReturnValue(failed);
    mockRunMigrations.mockImplementation(() => {
      throw new Error('migration failed');
    });
    const { getDatabase } = importGetDatabase();

    expect(() => getDatabase()).toThrow('migration failed');
    expect(failed.closeSync).toHaveBeenCalledTimes(1);
    expect(failed.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');

    // A second failed attempt opens a new connection instead of reusing one.
    expect(() => getDatabase()).toThrow('migration failed');
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(2);
    expect(failed.closeSync).toHaveBeenCalledTimes(2);
  });

  it('closes the connection and skips migrations when enabling foreign keys fails', () => {
    const failed = fakeDb();
    failed.execSync.mockImplementation(() => {
      throw new Error('pragma failed');
    });
    mockOpenDatabaseSync.mockReturnValue(failed);
    const { getDatabase } = importGetDatabase();

    expect(() => getDatabase()).toThrow('pragma failed');
    expect(failed.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    expect(mockRunMigrations).not.toHaveBeenCalled();
    expect(failed.closeSync).toHaveBeenCalledTimes(1);
  });

  it('retries the whole initialization and returns the connection once migrations succeed', () => {
    const failed = fakeDb();
    const good = fakeDb();
    mockOpenDatabaseSync.mockReturnValueOnce(failed).mockReturnValueOnce(good);
    mockRunMigrations
      .mockImplementationOnce(() => {
        throw new Error('migration failed');
      })
      .mockImplementation(() => undefined);
    const { getDatabase } = importGetDatabase();

    expect(() => getDatabase()).toThrow('migration failed');
    expect(failed.closeSync).toHaveBeenCalledTimes(1);

    expect(getDatabase()).toBe(good);
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(2);
    expect(failed.execSync).toHaveBeenCalledTimes(1);
    expect(good.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    expect(mockRunMigrations).toHaveBeenCalledTimes(2);
    expect(good.closeSync).not.toHaveBeenCalled();

    // Once initialized, calls reuse the same connection.
    expect(getDatabase()).toBe(good);
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(2);
    expect(mockRunMigrations).toHaveBeenCalledTimes(2);
  });
});
