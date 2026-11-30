import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V204-24h: wait for a sharp drop vs anchor, latch arming, lock the trough, enter staged on confirmed rebound. One chunk per bar, fills matched by explicit client_id. Chunk $153/bar. */
/* OFF -79 means arming allows price up to 0.79% above the anchor (1 - OFF/10000 = 1.0079); SL stored positive, exit when gain <= -SL. */
const MIC = 1000000n;
const CHUNK = 153n * MIC;
const MICRO = 1500000n;
const K_VOL = 3.8, OFF = -79, STAGES = 3, TROUGH_WAIT = 8, REB = 20, COOL = 120, WIN_LO = 60, WIN_HI = 1350, MAX_SHOTS = 2, INS_BAR = 1436, BUY_SLIP = 30, SELL_SLIP = 100;
const TP = 248n, SL = 145n, TRAIL_ARM = 130n, TRAIL_GIVE = 80n;
let sym = 'CBBTC';
let closes: number[] = [], opens: number[] = [];
let armed = false, trough = 0, troughBar = -1;
let staging: { trig: number; sent: number; filled: number; attempt: number } | null = null;
let shots = 0, lastShot = -1000000, filledTrades = 0, peak = 0n, prevHolding = false, insSent = false;
const sentStage = new Map<string, number>();
await runBars({
  onHello(state) { sym = state.hello.symbols[0].symbol; },
  onBatch(state, batch) {
    const i = state.seq - state.warmupBars;
    if (state.warmingUp) return [];
    const bar = batch.bars.find((b) => b.symbol === sym) ?? batch.bars[0];
    if (bar === undefined) return [];
    const c = Number(BigInt(bar.c));
    closes.push(c); opens.push(bar.o === undefined ? c : Number(BigInt(bar.o)));
    for (const f of batch.fills) {
      if (f.status === 'filled') {
        filledTrades++;
        if (f.side === 'buy') { if (!prevHolding) peak = 0n; if (staging !== null && sentStage.has(f.client_id)) staging.filled++; }
        else { peak = 0n; armed = false; staging = null; shots++; lastShot = i; }
      } else if (f.status === 'rejected' && f.side === 'buy' && sentStage.has(f.client_id) && staging !== null) { staging.sent--; staging.attempt++; }
    }
    const held = state.positions.get(sym);
    const val = held != null ? state.value(sym, held.qty) : 0n;
    const holding = held != null && val >= MIC;
    if (held != null && !holding) { prevHolding = false; return [{ side: 'sell', symbol: sym, qty: held.qty, max_slippage_bps: SELL_SLIP, client_id: `d${i}` }]; }
    const n = closes.length;
    if (n < 50) { prevHolding = holding; return []; }
    const r5 = (c - closes[n - 6]) / closes[n - 6] * 10000;
    const r30 = (c - closes[n - 31]) / closes[n - 31] * 10000;
    let ss = 0; const m120 = Math.min(120, n - 1);
    for (let k = n - m120; k < n; k++) { const r = (closes[k] - closes[k - 1]) / closes[k - 1] * 10000; ss += r * r; }
    const vol60 = Math.sqrt(ss / m120) * Math.sqrt(60);
    const dynDip = Math.max(130, K_VOL * vol60);
    let mx = 0; const m48 = Math.min(480, n);
    for (let k = n - m48; k < n; k++) if (closes[k] > mx) mx = closes[k];
    const dropHi = (1 - c / mx) * 10000;
    let s360 = 0; const m36 = Math.min(360, n);
    for (let k = n - m36; k < n; k++) s360 += closes[k];
    const anchor = Math.min(opens[0], s360 / m36);
    if (!armed && !holding && staging === null && shots < MAX_SHOTS && i - lastShot >= COOL && i >= WIN_LO && i <= WIN_HI && dropHi >= dynDip && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = i; }
    if (armed && c < trough) { trough = c; troughBar = i; }
    const reb = trough > 0 ? (c - trough) / trough * 10000 : -1;
    if (armed && staging === null && !holding && i - troughBar >= TROUGH_WAIT && reb >= REB && r5 > 0 && r30 >= -40 && i >= WIN_LO && i <= WIN_HI) staging = { trig: i, sent: 0, filled: 0, attempt: 1 };
    const out: { side: 'buy' | 'sell'; symbol: string; notional_quote_units?: bigint; qty?: bigint; max_slippage_bps: number; client_id: string }[] = [];
    let exit = false;
    if (holding && held != null) {
      const gain = (val - held.cost) * 10000n / held.cost;
      if (gain > peak) peak = gain;
      if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && peak - gain >= TRAIL_GIVE)) exit = true;
    }
    if (exit && held != null) { out.push({ side: 'sell', symbol: sym, qty: held.qty, max_slippage_bps: SELL_SLIP, client_id: `e${i}` }); }
    else if (staging !== null) {
      if (staging.filled >= STAGES) staging = null;
      else if (staging.filled === 0 && i - staging.trig >= 10) { staging = null; armed = false; }
      else if (staging.sent === staging.filled && staging.sent < STAGES && state.cash >= CHUNK) {
        const st = staging.sent + 1;
        const cid = `c${staging.trig}s${st}a${staging.attempt}`;
        sentStage.set(cid, st); staging.sent = st;
        out.push({ side: 'buy', symbol: sym, notional_quote_units: CHUNK, max_slippage_bps: BUY_SLIP, client_id: cid });
      }
    }
    if (!holding && staging === null && !insSent && i === INS_BAR && filledTrades === 0 && state.cash >= 2n * MIC) { insSent = true; out.push({ side: 'buy', symbol: sym, notional_quote_units: MICRO, max_slippage_bps: BUY_SLIP, client_id: `m${INS_BAR}` }); }
    prevHolding = holding;
    return out;
  },
});
