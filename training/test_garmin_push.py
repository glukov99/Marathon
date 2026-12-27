"""Self-check for garmin_push.py's failure handling (7 Dec 2026). No network, no Garmin.

  ~/.venvs/garmin/bin/python training/test_garmin_push.py
"""
import subprocess, urllib.request
import garmin_push as gp


def test_overrides_failure_stops_instead_of_base_plan():
    # 7 Dec: the Apps Script reset the connection at wake-up, the job pushed the base plan and undid a move.
    real_out, real_open = subprocess.check_output, urllib.request.urlopen
    subprocess.check_output = lambda *a, **k: 'token'
    def reset(*a, **k): raise ConnectionResetError(54, 'Connection reset by peer')
    urllib.request.urlopen = reset
    try:
        gp.overrides()
    except ConnectionResetError:
        pass
    else:
        raise AssertionError('overrides() returned a plan without skips and moves')
    finally:
        subprocess.check_output, urllib.request.urlopen = real_out, real_open


def test_network_error_is_retried():
    calls, waits = [], []
    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise TimeoutError('The read operation timed out')
        return 'ok'
    assert gp.with_retries(flaky, sleep=waits.append) == 'ok'
    assert len(calls) == 3 and waits == [60, 60], (calls, waits)


def test_gives_up_after_three_tries():
    calls = []
    def down():
        calls.append(1)
        raise ConnectionResetError(54, 'reset')
    try:
        gp.with_retries(down, sleep=lambda s: None)
    except ConnectionResetError:
        pass
    else:
        raise AssertionError('no error after 3 failed tries')
    assert len(calls) == 3, calls


def test_other_errors_are_not_retried():
    calls = []
    def bug():
        calls.append(1)
        raise ValueError('bad amount')
    try:
        gp.with_retries(bug, sleep=lambda s: None)
    except ValueError:
        pass
    assert len(calls) == 1, calls


def test_job_downloads_files_icloud_took_off_the_disk():
    # 22-27 Dec: iCloud had offloaded this script; without the key Python read an empty file, exited 0 and pushed nothing.
    import pathlib, plistlib
    job = pathlib.Path.home() / 'Library/LaunchAgents/com.lifehub.garmin-push.plist'
    if not job.exists():
        return  # not the Mac that runs the job
    assert plistlib.loads(job.read_bytes()).get('MaterializeDatalessFiles') is True, 'the job cannot read offloaded files'


if __name__ == '__main__':
    tests = [v for k, v in dict(globals()).items() if k.startswith('test_')]
    for t in tests:
        t()
        print('ok', t.__name__)
    print(f'garmin_push self-check: {len(tests)} passed')
