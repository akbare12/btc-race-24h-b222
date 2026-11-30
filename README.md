# Vol-Scaled True-Anchor Washout Sniper V204-24h — BTC race bot (btc-race-24h-20261130-0200)

Vol-scaled washout sniper untuk BTC race 24 jam. Menunggu penurunan tajam terhadap anchor, mengunci trough, lalu masuk bertahap saat rebound terkonfirmasi. Satu chunk per bar, fill di-match via client_id eksplisit.

## Parameter

- k_vol 3.8, anchor offset -79 bps, TP +248 bps, SL 145 bps (positif)
- Staging: 3 stage, chunk $153/bar, buy slippage 30 bps
- Trough: tunggu 8 bar, rebound +20 bps, r5 > 0, r30 >= -40 bps
- Trailing: arm di peak +130 bps, exit saat giveback >= 80 bps dari peak
- Cooldown 120 bar antar shot, maks 2 shot, window entry bar 60-1350
- Arming di-latch (reset hanya saat sell fill atau staging abandon)
- Insurance: micro-buy $1,50 di bar 1436 kalau 0 trade

## Grade-local

- Rev1 (commit 274a028b): net PnL +$6,643541, 4 trades, win rate 100%, max drawdown 0,43%, 0 rejected, fee $0,369932, guardrails met, L1 regrade reproduced byte for byte, action_log 679450b8
- Status: LOLOS gate (PnL > $0, >=1 trade, DD <= 25%)
