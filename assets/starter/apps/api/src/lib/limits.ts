// Bounded admission counters for the bundled single-process demo.
export class Gate {
  active = 0;
  constructor(readonly maximum: number) {}

  enter() {
    if (this.active >= this.maximum) return null;
    this.active++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active--;
    };
  }
}

export class Bucket {
  private tokens: number;
  private at = performance.now();

  constructor(private readonly perMinute: number, private readonly burst: number) {
    this.tokens = burst;
  }

  take() {
    const now = performance.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) * this.perMinute) / 60_000);
    this.at = now;
    if (this.tokens < 1) return Math.max(1, Math.ceil(((1 - this.tokens) * 60) / this.perMinute));
    this.tokens--;
    return 0;
  }
}

export class KeyedBuckets {
  private readonly entries = new Map<string, Bucket>();

  constructor(private readonly perMinute: number, private readonly burst: number, private readonly maximum: number) {}

  take(key: string) {
    let bucket = this.entries.get(key);
    if (!bucket) {
      if (this.entries.size >= this.maximum) this.entries.delete(this.entries.keys().next().value!);
      bucket = new Bucket(this.perMinute, this.burst);
    }
    this.entries.delete(key);
    this.entries.set(key, bucket);
    return bucket.take();
  }
}
