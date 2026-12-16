// Keeps calls in a small JSON file (or only in memory for tests).
import fs from 'node:fs';
import path from 'node:path';

export class CallStore {
  constructor(filePath) {
    this.filePath = filePath || null;
    this.calls = [];
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        this.calls = JSON.parse(fs.readFileSync(this.filePath, 'utf8')).calls || [];
      } catch {
        this.calls = [];
      }
    }
  }

  save() {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = this.filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ calls: this.calls }, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  add(call) {
    this.calls.push(call);
    this.save();
    return call;
  }

  get(id) {
    return this.calls.find((c) => c.id === id);
  }

  update(id, changes) {
    const call = this.get(id);
    if (!call) return undefined;
    Object.assign(call, changes, { updatedAt: new Date().toISOString() });
    this.save();
    return call;
  }

  list() {
    return [...this.calls];
  }
}
