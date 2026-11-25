"""PowerPoint 차례 지키기 — 여러 작업이 동시에 PowerPoint(COM)를 쓰면 서로 꺼 버린다. 파일 잠금으로 하나씩.

  from pptlock import ppt_lock
  with ppt_lock():  ... PowerPoint 쓰는 일 ...
"""
import contextlib
import os
import time
from pathlib import Path

LOCK = Path(os.environ.get("TEMP", ".")) / "deck22_powerpoint.lock"


@contextlib.contextmanager
def ppt_lock(timeout=900):
    t0 = time.time()
    while True:
        try:
            fd = os.open(str(LOCK), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
            break
        except FileExistsError:
            try:
                if time.time() - LOCK.stat().st_mtime > timeout:     # 오래된 잠금은 버린다
                    LOCK.unlink(missing_ok=True)
                    continue
            except FileNotFoundError:
                continue
            if time.time() - t0 > timeout:
                raise TimeoutError("PowerPoint 차례를 기다리다 시간 초과")
            time.sleep(2)
    try:
        yield
    finally:
        LOCK.unlink(missing_ok=True)
