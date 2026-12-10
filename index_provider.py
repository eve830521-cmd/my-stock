"""
index_provider.py
글로벌 주요 지수(코스피 200 · S&P 500 · 나스닥 100 및 레지스트리 확장 지수) 데이터 수집 및 SQLite 캐시 엔진.
- 기존 개별종목 캐시(my-list/)와 완전히 분리된 index-data/index_cache.db 사용
- 코스피 200: .env의 KRX_ID / KRX_PW로 pykrx 공식 일별 PER·선행PER·PBR·배당수익률 수집 (미설정/장애 시 WorldPERatio·FRED 자동 폴백)
- S&P 500: Yale Shiller ie_data.xls (shillerdata.com 최신 링크 자동 탐색) + WorldPERatio + WSJ + FRED
- 나스닥 100: WorldPERatio(1990~현재 월별 PER) + Siblis Research + WSJ + FRED
- 주가/지수: FinanceDataReader + Yahoo Finance v8 API (requests 직결로 Windows 한글경로 curl_cffi SSL 오류 원천 회피)
"""

from __future__ import annotations

import io
import json
import math
import os
import re
import sqlite3
import threading
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import bs4
import FinanceDataReader as fdr
import pandas as pd
import requests
from dotenv import load_dotenv
from requests.adapters import HTTPAdapter

ROOT_DIR = Path(__file__).resolve().parent
REGISTRY_PATH = ROOT_DIR / "index_registry.json"
INDEX_DATA_DIR = ROOT_DIR / "index-data"
INDEX_DB_PATH = INDEX_DATA_DIR / "index_cache.db"
ENV_PATH = ROOT_DIR / ".env"

_db_lock = threading.Lock()
_krx_lock = threading.Lock()
_fred_lock = threading.Lock()
_krx_login_state: dict[str, Any] = {
    "attempted": False,
    "ok": False,
    "id_used": None,
    "message": "",
    "last_ts": 0.0,
}

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
}

_http = requests.Session()
_http.headers.update(HTTP_HEADERS)
_adapter = HTTPAdapter(pool_connections=12, pool_maxsize=12)
_http.mount("https://", _adapter)
_http.mount("http://", _adapter)

SHILLER_FALLBACK_URL = (
    "https://img1.wsimg.com/blobby/go/e5e77e0b-59d1-44d9-ab25-4763ac982e53/downloads/ie_data.xls"
)


# ---------------------------------------------------------------------------
# 1. Registry & SQLite Cache
# ---------------------------------------------------------------------------
def load_index_registry() -> dict[str, Any]:
    with open(REGISTRY_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def get_index_config(index_key: str) -> dict[str, Any] | None:
    reg = load_index_registry()
    for item in reg.get("indices", []):
        if item.get("key") == index_key:
            return item
    return None


def _get_conn() -> sqlite3.Connection:
    INDEX_DATA_DIR.mkdir(parents=True, exist_ok=True)
    return sqlite3.connect(str(INDEX_DB_PATH), timeout=30, check_same_thread=False)


def init_index_db() -> None:
    with _db_lock:
        conn = _get_conn()
        try:
            c = conn.cursor()
            c.execute("PRAGMA journal_mode=WAL;")
            c.execute(
                """
                CREATE TABLE IF NOT EXISTS source_cache (
                    cache_key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    fetched_date TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


init_index_db()


def _cache_get(cache_key: str, max_age_days: int = 0) -> Any | None:
    """
    max_age_days=0 이면 오늘(당일) 수집된 캐시만 유효.
    max_age_days>0 이면 해당 일수 이내 캐시 유효.
    """
    with _db_lock:
        conn = _get_conn()
        try:
            c = conn.cursor()
            c.execute(
                "SELECT payload, fetched_date FROM source_cache WHERE cache_key = ?",
                (cache_key,),
            )
            row = c.fetchone()
        finally:
            conn.close()
    if not row:
        return None
    payload_str, fetched_date = row
    try:
        d = date.fromisoformat(fetched_date)
        if (date.today() - d).days <= max_age_days:
            return json.loads(payload_str)
    except Exception:
        return None
    return None


def _cache_get_stale(cache_key: str) -> Any | None:
    """네트워크 장애 시 오래된 캐시라도 폴백 반환."""
    with _db_lock:
        conn = _get_conn()
        try:
            c = conn.cursor()
            c.execute("SELECT payload FROM source_cache WHERE cache_key = ?", (cache_key,))
            row = c.fetchone()
        finally:
            conn.close()
    if not row:
        return None
    try:
        return json.loads(row[0])
    except Exception:
        return None


def _cache_set(cache_key: str, data: Any) -> None:
    now_iso = datetime.now().isoformat(timespec="seconds")
    today_iso = date.today().isoformat()
    payload = json.dumps(data, ensure_ascii=False)
    with _db_lock:
        conn = _get_conn()
        try:
            c = conn.cursor()
            c.execute(
                """
                INSERT OR REPLACE INTO source_cache (cache_key, payload, fetched_date, updated_at)
                VALUES (?, ?, ?, ?)
                """,
                (cache_key, payload, today_iso, now_iso),
            )
            conn.commit()
        finally:
            conn.close()


def _reload_env() -> dict[str, str]:
    if ENV_PATH.exists():
        load_dotenv(ENV_PATH, override=True)
    return {
        "krx_id": (os.getenv("KRX_ID") or "").strip(),
        "krx_pw": (os.getenv("KRX_PW") or "").strip(),
        "ecos_key": (os.getenv("ECOS_API_KEY") or "").strip(),
    }


def _safe_float(v: Any) -> float | None:
    if v is None:
        return None
    if isinstance(v, str):
        s = v.strip().replace(",", "").replace("%", "")
        if not s or s in (".", "-", "N/A", "NA", "nan", "None", "..."):
            return None
        v = s
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------------------
# 2. Index Price History (Daily -> Weekly W-FRI)
# ---------------------------------------------------------------------------
def _fetch_yahoo_v8_daily(symbol: str, start_date: str = "1990-01-01") -> list[dict[str, Any]]:
    p1 = int(datetime.strptime(start_date, "%Y-%m-%d").timestamp())
    p2 = int(time.time()) + 86400
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
    params = {"period1": p1, "period2": p2, "interval": "1d", "events": "history"}
    r = _http.get(url, params=params, timeout=20)
    r.raise_for_status()
    payload = r.json()
    res = (payload.get("chart") or {}).get("result") or []
    if not res:
        return []
    result = res[0]
    timestamps = result.get("timestamp") or []
    quote = ((result.get("indicators") or {}).get("quote") or [{}])[0]
    closes = quote.get("close") or []
    records = []
    for ts, cl in zip(timestamps, closes):
        v = _safe_float(cl)
        if v is None or v <= 0:
            continue
        dt_str = datetime.utcfromtimestamp(ts).strftime("%Y-%m-%d")
        records.append({"date": dt_str, "close": round(v, 4)})
    return records


def fetch_index_daily_prices(
    cfg: dict[str, Any], start_date: str = "1990-01-01", refresh: bool = False
) -> pd.DataFrame:
    key = cfg["key"]
    cache_key = f"price_daily:{key}"
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=0)
        if cached:
            df = pd.DataFrame(cached)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True)

    tickers = cfg.get("price_tickers") or {}
    fdr_sym = tickers.get("fdr")
    yahoo_sym = tickers.get("yahoo")

    records: list[dict[str, Any]] = []
    # 1) Try Yahoo v8 first for US indices (full 1990~ history fast), FDR first for KR indices
    order = (
        [("fdr", fdr_sym), ("yahoo", yahoo_sym)]
        if cfg.get("market") == "KR"
        else [("yahoo", yahoo_sym), ("fdr", fdr_sym)]
    )

    for src, sym in order:
        if not sym:
            continue
        try:
            if src == "fdr":
                df_raw = fdr.DataReader(sym, start_date)
                if df_raw is not None and not df_raw.empty and "Close" in df_raw.columns:
                    tmp = df_raw[["Close"]].dropna().reset_index()
                    date_col = tmp.columns[0]
                    for _, row in tmp.iterrows():
                        v = _safe_float(row["Close"])
                        if v is not None and v > 0:
                            records.append(
                                {
                                    "date": pd.to_datetime(row[date_col]).strftime("%Y-%m-%d"),
                                    "close": round(v, 4),
                                }
                            )
            else:
                records = _fetch_yahoo_v8_daily(sym, start_date)
            if len(records) >= 50:
                break
        except Exception:
            records = []

    if records:
        # Deduplicate by date keeping last
        dedup = {r["date"]: r for r in records}
        clean = [dedup[k] for k in sorted(dedup.keys())]
        _cache_set(cache_key, clean)
        df = pd.DataFrame(clean)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)

    stale = _cache_get_stale(cache_key)
    if stale:
        df = pd.DataFrame(stale)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)
    return pd.DataFrame(columns=["date", "close"])


# ---------------------------------------------------------------------------
# 3. FRED CSV & ECOS Korean 10Y Treasury Yield
# ---------------------------------------------------------------------------
def fetch_fred_series(series_id: str, refresh: bool = False) -> pd.DataFrame:
    if not series_id:
        return pd.DataFrame(columns=["date", "value"])
    cache_key = f"fred:{series_id}"
    with _fred_lock:
        if not refresh:
            cached = _cache_get(cache_key, max_age_days=0)
            if cached:
                df = pd.DataFrame(cached)
                df["date"] = pd.to_datetime(df["date"])
                return df.sort_values("date").reset_index(drop=True)

        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"
        try:
            # FRED Akamai WAF는 브라우저 UA 위조 요청을 지연시키므로 기본 requests 헤더로 직결
            r = requests.get(url, timeout=15)
            r.raise_for_status()
            lines = r.text.strip().splitlines()
            records = []
            for line in lines[1:]:
                parts = line.split(",")
                if len(parts) < 2:
                    continue
                v = _safe_float(parts[1])
                if v is not None:
                    records.append({"date": parts[0].strip(), "value": v})
            if records:
                _cache_set(cache_key, records)
                df = pd.DataFrame(records)
                df["date"] = pd.to_datetime(df["date"])
                return df.sort_values("date").reset_index(drop=True)
        except Exception:
            pass

    stale = _cache_get_stale(cache_key)
    if stale:
        df = pd.DataFrame(stale)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)
    return pd.DataFrame(columns=["date", "value"])


def fetch_ecos_daily_rate(
    stat_code: str, item_code: str, start_yyyymmdd: str = "20060101", refresh: bool = False
) -> tuple[pd.DataFrame, bool]:
    env = _reload_env()
    ecos_key = env["ecos_key"]
    if not ecos_key:
        return pd.DataFrame(columns=["date", "value"]), False

    cache_key = f"ecos:{stat_code}:{item_code}"
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=0)
        if cached:
            df = pd.DataFrame(cached)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True), True

    end_yyyymmdd = date.today().strftime("%Y%m%d")
    records: list[dict[str, Any]] = []
    try:
        # ECOS caps single response rows; paginate by 10000
        start_idx = 1
        step = 10000
        while True:
            url = (
                f"https://ecos.bok.or.kr/api/StatisticSearch/{ecos_key}/json/kr/"
                f"{start_idx}/{start_idx + step - 1}/{stat_code}/D/{start_yyyymmdd}/{end_yyyymmdd}/{item_code}"
            )
            r = _http.get(url, timeout=20)
            r.raise_for_status()
            payload = r.json()
            rows = (payload.get("StatisticSearch") or {}).get("row") or []
            if not rows:
                break
            for row in rows:
                t = str(row.get("TIME") or "").strip()
                v = _safe_float(row.get("DATA_VALUE"))
                if len(t) == 8 and v is not None:
                    records.append({"date": f"{t[:4]}-{t[4:6]}-{t[6:8]}", "value": v})
            total_cnt = int((payload.get("StatisticSearch") or {}).get("list_total_count") or 0)
            if start_idx + step - 1 >= total_cnt or len(rows) < step:
                break
            start_idx += step
    except Exception:
        records = []

    if records:
        _cache_set(cache_key, records)
        df = pd.DataFrame(records)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True), True

    stale = _cache_get_stale(cache_key)
    if stale:
        df = pd.DataFrame(stale)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True), True
    return pd.DataFrame(columns=["date", "value"]), False


# ---------------------------------------------------------------------------
# 4. KRX Official Index Fundamental (pykrx with explicit .env login)
# ---------------------------------------------------------------------------
def _ensure_krx_auth(force_retry: bool = False) -> tuple[bool, str, bool]:
    """
    Returns (login_ok, message, krx_configured).
    """
    env = _reload_env()
    krx_id = env["krx_id"]
    krx_pw = env["krx_pw"]
    if not krx_id or not krx_pw:
        return False, "KRX_ID/KRX_PW 미설정 (.env 등록 시 공식 일별 PER·PBR·배당수익률 활성화)", False

    with _krx_lock:
        now = time.time()
        # Reuse valid session for 25 minutes unless credentials changed or forced
        if (
            not force_retry
            and _krx_login_state["attempted"]
            and _krx_login_state["id_used"] == krx_id
            and (now - _krx_login_state["last_ts"]) < 1500
        ):
            return _krx_login_state["ok"], _krx_login_state["message"], True

        try:
            from pykrx.website.comm import auth as krx_auth

            krx_sess = krx_auth.build_krx_session(krx_id, krx_pw)
            if krx_sess is not None and krx_sess.is_valid():
                krx_auth.set_auth_session(krx_sess)
                _krx_login_state.update(
                    {
                        "attempted": True,
                        "ok": True,
                        "id_used": krx_id,
                        "message": "KRX 정보데이터시스템 공식 로그인 성공",
                        "last_ts": now,
                    }
                )
                return True, _krx_login_state["message"], True
            else:
                _krx_login_state.update(
                    {
                        "attempted": True,
                        "ok": False,
                        "id_used": krx_id,
                        "message": "KRX 로그인 실패 (아이디/비밀번호 또는 KRX 세션 응답 확인 필요)",
                        "last_ts": now,
                    }
                )
                return False, _krx_login_state["message"], True
        except Exception as e:
            _krx_login_state.update(
                {
                    "attempted": True,
                    "ok": False,
                    "id_used": krx_id,
                    "message": f"KRX 로그인 오류: {type(e).__name__}",
                    "last_ts": now,
                }
            )
            return False, _krx_login_state["message"], True


def fetch_krx_index_fundamental(
    krx_index_code: str, start_year: int = 2006, refresh: bool = False
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    KRX 정보데이터시스템 공식 지수 밸류에이션(종가, PER, 선행PER, PBR, 배당수익률) 일별 수집.
    증분 캐싱: 과거 완료 연도는 영구 캐시하고, 최근 구간만 증분 조회하여 속도 최적화.
    """
    cache_key = f"krx_fund:{krx_index_code}"
    login_ok, login_msg, krx_configured = _ensure_krx_auth(force_retry=refresh)

    # 당일 캐시 확인 (이미 KRX 공식 데이터로 오늘 수집 완료된 경우 즉시 반환)
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=0)
        if cached and len(cached) >= 50:
            df = pd.DataFrame(cached)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True), {
                "mode": "official_krx",
                "krx_configured": krx_configured,
                "krx_login_ok": True,
                "message": "KRX 정보데이터시스템 공식 일별 PER·PBR·배당수익률 (당일 캐시)",
            }

    if not login_ok:
        # 기존에 받아둔 KRX 캐시가 있으면 만료되었더라도 먼저 활용 가능 여부 점검
        stale = _cache_get_stale(cache_key)
        if stale and len(stale) >= 50:
            df = pd.DataFrame(stale)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True), {
                "mode": "official_krx_cached",
                "krx_configured": krx_configured,
                "krx_login_ok": False,
                "message": f"KRX 기존 공식 캐시 사용 ({login_msg})",
            }
        return pd.DataFrame(), {
            "mode": "fallback_public",
            "krx_configured": krx_configured,
            "krx_login_ok": False,
            "message": login_msg,
        }

    # 증분 수집 시작점 계산
    existing_records: list[dict[str, Any]] = [] if refresh else (_cache_get_stale(cache_key) or [])
    existing_map = {r["date"]: r for r in existing_records if "date" in r}

    today = date.today()
    if existing_map and not refresh:
        last_dt = date.fromisoformat(max(existing_map.keys()))
        fetch_start = max(date(start_year, 1, 1), last_dt - timedelta(days=14))
    else:
        fetch_start = date(start_year, 1, 1)

    try:
        from pykrx import stock as krx_stock

        cur = fetch_start
        while cur <= today:
            chunk_end = min(date(cur.year + 2, 12, 31), today)
            s_str = cur.strftime("%Y%m%d")
            e_str = chunk_end.strftime("%Y%m%d")
            df_chunk = krx_stock.get_index_fundamental(s_str, e_str, krx_index_code)
            if df_chunk is not None and not df_chunk.empty:
                for idx_dt, row in df_chunk.iterrows():
                    dt_iso = pd.to_datetime(idx_dt).strftime("%Y-%m-%d")
                    existing_map[dt_iso] = {
                        "date": dt_iso,
                        "close": _safe_float(row.get("종가")),
                        "PER": _safe_float(row.get("PER")),
                        "FWD_PER": _safe_float(row.get("선행PER")),
                        "PBR": _safe_float(row.get("PBR")),
                        "DY": _safe_float(row.get("배당수익률")),
                    }
            cur = chunk_end + timedelta(days=1)
    except Exception as e:
        if existing_map:
            clean = [existing_map[k] for k in sorted(existing_map.keys())]
            df = pd.DataFrame(clean)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True), {
                "mode": "official_krx_cached",
                "krx_configured": True,
                "krx_login_ok": False,
                "message": f"KRX 일부 갱신 실패({type(e).__name__}) · 기존 공식 캐시 사용",
            }
        return pd.DataFrame(), {
            "mode": "fallback_public",
            "krx_configured": True,
            "krx_login_ok": False,
            "message": f"KRX 수집 실패({type(e).__name__}) · 공개 소스 폴백",
        }

    if existing_map:
        clean = [existing_map[k] for k in sorted(existing_map.keys())]
        _cache_set(cache_key, clean)
        df = pd.DataFrame(clean)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True), {
            "mode": "official_krx",
            "krx_configured": True,
            "krx_login_ok": True,
            "message": "KRX 정보데이터시스템 공식 일별 PER·선행PER·PBR·배당수익률",
        }

    return pd.DataFrame(), {
        "mode": "fallback_public",
        "krx_configured": True,
        "krx_login_ok": True,
        "message": "KRX 응답이 비어 있어 공개 소스 폴백 적용",
    }


# ---------------------------------------------------------------------------
# 5. Yale Shiller S&P 500 Dataset (ie_data.xls)
# ---------------------------------------------------------------------------
def _discover_shiller_url() -> str:
    try:
        r = _http.get("https://shillerdata.com/", timeout=12)
        if r.status_code == 200:
            links = re.findall(r'href="([^"]*ie_data\.xls[^"]*)"', r.text, re.I)
            if links:
                u = links[0]
                if u.startswith("//"):
                    u = "https:" + u
                elif u.startswith("/"):
                    u = "https://shillerdata.com" + u
                return u
    except Exception:
        pass
    return SHILLER_FALLBACK_URL


def fetch_shiller_sp500(refresh: bool = False) -> pd.DataFrame:
    cache_key = "shiller:sp500"
    if not refresh:
        # Shiller updates monthly; refresh once every 3 days unless forced
        cached = _cache_get(cache_key, max_age_days=3)
        if cached:
            df = pd.DataFrame(cached)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True)

    urls = [_discover_shiller_url(), SHILLER_FALLBACK_URL]
    raw_bytes = None
    for u in dict.fromkeys(urls):
        try:
            r = _http.get(u, timeout=25)
            if r.status_code == 200 and len(r.content) > 100_000:
                raw_bytes = r.content
                break
        except Exception:
            continue

    records: list[dict[str, Any]] = []
    if raw_bytes:
        try:
            df_raw = pd.read_excel(io.BytesIO(raw_bytes), sheet_name="Data", skiprows=7)
            for _, row in df_raw.iterrows():
                d_raw = _safe_float(row.iloc[0])
                if d_raw is None or d_raw < 1950.0:
                    continue
                # Shiller date format: YYYY.MM where October is .10 (float 2024.1)
                s = f"{d_raw:.2f}"
                y_str, m_str = s.split(".")
                yr, mo = int(y_str), int(m_str)
                if not (1 <= mo <= 12):
                    continue
                # Represent as month-end date
                dt_end = (pd.Timestamp(yr, mo, 1) + pd.offsets.MonthEnd(0)).strftime("%Y-%m-%d")
                records.append(
                    {
                        "date": dt_end,
                        "P": _safe_float(row.iloc[1]),
                        "D": _safe_float(row.iloc[2]),
                        "E": _safe_float(row.iloc[3]),
                        "CPI": _safe_float(row.iloc[4]),
                        "GS10": _safe_float(row.iloc[6]),
                        "CAPE": _safe_float(row.iloc[12]) if len(row) > 12 else None,
                        "ECY_shiller": (
                            round(_safe_float(row.iloc[18]) * 100.0, 4)
                            if len(row) > 18 and _safe_float(row.iloc[18]) is not None and abs(_safe_float(row.iloc[18])) < 1.0
                            else None
                        ),
                    }
                )
        except Exception:
            records = []

    if records:
        _cache_set(cache_key, records)
        df = pd.DataFrame(records)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)

    stale = _cache_get_stale(cache_key)
    if stale:
        df = pd.DataFrame(stale)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)
    return pd.DataFrame(columns=["date", "P", "D", "E", "CPI", "GS10", "CAPE"])


# ---------------------------------------------------------------------------
# 6. WorldPERatio Monthly PER (1990~Present)
# ---------------------------------------------------------------------------
def fetch_worldperatio_pe(url: str, refresh: bool = False) -> pd.DataFrame:
    if not url:
        return pd.DataFrame(columns=["date", "PER"])
    cache_key = f"wpr:{url}"
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=1)
        if cached:
            df = pd.DataFrame(cached)
            df["date"] = pd.to_datetime(df["date"])
            return df.sort_values("date").reset_index(drop=True)

    records: list[dict[str, Any]] = []
    try:
        r = _http.get(url, timeout=20)
        r.raise_for_status()
        m = re.search(r"detailPE_data\s*=\s*(\[.*?\]);", r.text, re.S)
        if m:
            pts = re.findall(
                r"\[Date\.UTC\(\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})\s*\)\s*,\s*([0-9.\-]+)\s*\]",
                m.group(1),
            )
            for y_s, m0_s, d_s, val_s in pts:
                yr = int(y_s)
                mo = int(m0_s) + 1  # JS Date.UTC month is 0-indexed
                val = _safe_float(val_s)
                if yr >= 1985 and 1 <= mo <= 12 and val is not None and val > 0:
                    dt_end = (pd.Timestamp(yr, mo, 1) + pd.offsets.MonthEnd(0)).strftime("%Y-%m-%d")
                    records.append({"date": dt_end, "PER": round(val, 4)})
    except Exception:
        records = []

    if records:
        dedup = {r["date"]: r for r in records}
        clean = [dedup[k] for k in sorted(dedup.keys())]
        _cache_set(cache_key, clean)
        df = pd.DataFrame(clean)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)

    stale = _cache_get_stale(cache_key)
    if stale:
        df = pd.DataFrame(stale)
        df["date"] = pd.to_datetime(df["date"])
        return df.sort_values("date").reset_index(drop=True)
    return pd.DataFrame(columns=["date", "PER"])


# ---------------------------------------------------------------------------
# 7. WSJ Market Data & Siblis Research Live Snapshots (Trailing / Forward PE, DY, CAPE)
# ---------------------------------------------------------------------------
def fetch_wsj_snapshots(refresh: bool = False) -> dict[str, dict[str, Any]]:
    cache_key = "wsj:peyields"
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=0)
        if cached:
            return cached

    result: dict[str, dict[str, Any]] = {}
    try:
        r = _http.get("https://www.wsj.com/market-data/stocks/peyields", timeout=15)
        r.raise_for_status()
        soup = bs4.BeautifulSoup(r.text, "html.parser")
        for tbl in soup.find_all("table"):
            rows = [
                [td.get_text(strip=True) for td in tr.find_all(["th", "td"])]
                for tr in tbl.find_all("tr")
            ]
            as_of = ""
            if len(rows) >= 2 and len(rows[1]) >= 2:
                as_of = rows[1][1].replace("†", "").strip()
            for row in rows[2:]:
                if len(row) >= 6:
                    idx_name = row[0].strip()
                    result[idx_name] = {
                        "as_of": as_of,
                        "trailing_pe": _safe_float(row[1]),
                        "year_ago_pe": _safe_float(row[2]),
                        "forward_pe": _safe_float(row[3]),
                        "div_yield": _safe_float(row[4]),
                        "year_ago_dy": _safe_float(row[5]),
                        "source": "WSJ Market Data",
                    }
    except Exception:
        result = {}

    if result:
        _cache_set(cache_key, result)
        return result
    return _cache_get_stale(cache_key) or {}


def fetch_siblis_snapshot(url: str, refresh: bool = False) -> dict[str, Any]:
    if not url:
        return {}
    cache_key = f"siblis:{url}"
    if not refresh:
        cached = _cache_get(cache_key, max_age_days=1)
        if cached:
            return cached

    snapshot: dict[str, Any] = {}
    try:
        r = _http.get(url, timeout=15)
        r.raise_for_status()
        soup = bs4.BeautifulSoup(r.text, "html.parser")
        tables = soup.find_all("table")
        if tables:
            rows = [
                [td.get_text(strip=True) for td in tr.find_all(["th", "td"])]
                for tr in tables[0].find_all("tr")
            ]
            for row in rows:
                if row and "NASDAQ 100" in row[0].upper() and len(row) >= 5:
                    snapshot = {
                        "trailing_pe": _safe_float(row[1]),
                        "forward_pe": _safe_float(row[2]),
                        "implied_growth": row[3],
                        "cape": _safe_float(row[4]),
                        "source": "Siblis Research",
                    }
                    break
    except Exception:
        snapshot = {}

    if snapshot:
        _cache_set(cache_key, snapshot)
        return snapshot
    return _cache_get_stale(cache_key) or {}
