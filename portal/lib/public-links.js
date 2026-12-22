// Public links: a file or folder anyone can download from /p/<token>, without an account.
// Like shares, nothing is copied: the link points to the file in its owner's Downloads, so it dies with it.
// The token is the only key (24 random bytes): whoever has the link can download, until it expires or
// the pote who made it deletes it.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

export class PublicLinkStore {
  constructor(file) {
    this.file = file;
    this.items = null;
    this.saveTimer = null;
  }

  async all() {
    if (!this.items) {
      try {
        this.items = JSON.parse(await fs.readFile(this.file, 'utf8'));
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        this.items = [];
      }
    }
    const now = new Date().toISOString();
    const live = this.items.filter((l) => !l.expires || l.expires > now);
    if (live.length !== this.items.length) {
      this.items = live;
      await this.#save();
    }
    return this.items;
  }

  // null when unknown or expired
  async get(token) {
    if (!TOKEN_RE.test(token)) return null;
    return (await this.all()).find((l) => l.token === token) || null;
  }

  async #save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(this.items, null, 2), { mode: 0o600 });
    await fs.rename(tmp, this.file);
  }

  // owner: Transmission account whose Downloads holds the file; by: pote who made the link; days: 0 = no end
  async add({ owner, by, path: rel, days }) {
    const items = await this.all();
    const link = {
      token: crypto.randomBytes(24).toString('base64url'),
      owner,
      by,
      path: rel,
      createdAt: new Date().toISOString(),
      expires: days ? new Date(Date.now() + days * 86400e3).toISOString() : null,
      downloads: 0,
    };
    items.push(link);
    await this.#save();
    return link;
  }

  async remove(token) {
    const items = await this.all();
    const i = items.findIndex((l) => l.token === token);
    if (i < 0) return false;
    items.splice(i, 1);
    await this.#save();
    return true;
  }

  // Download counter: written at most once a minute (a film is one download, not one write per request)
  countDownload(link) {
    link.downloads = (link.downloads || 0) + 1;
    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => this.#save().catch((err) => console.error('public links:', err.message)), 60e3);
      this.saveTimer.unref();
    }
  }
}
