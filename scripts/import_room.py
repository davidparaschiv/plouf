#!/usr/bin/env python3
"""Create a Plouf V1 or V3 room and print its room ID."""
import argparse
import getpass
import json
import os
from pathlib import Path
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("payload", type=Path, help="V1 or V3 JSON payload")
    args = parser.parse_args()
    try:
        payload = json.loads(args.payload.read_text(encoding="utf-8"))
        room_type = payload.get("type") if isinstance(payload, dict) else None
        if room_type not in ("v1", "v3"):
            raise ValueError('The payload type must be "v1" or "v3".')

        secret_name = "PLOUF_ROOM_IMPORT_SECRET"
        secret = os.environ.get(secret_name) or getpass.getpass(f"{secret_name}: ")
        if room_type == "v1" and "password" not in payload:
            payload["password"] = getpass.getpass("Host password: ")
        if room_type == "v3" and "workspace_password" not in payload:
            payload["workspace_password"] = getpass.getpass("Workspace password: ")

        request = Request(
            f"https://nykrlwywykwkiezesubh.supabase.co/functions/v1/create-room-{room_type}",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-Plouf-Import-Secret": secret},
            method="POST",
        )
        with build_opener(NoRedirect).open(request, timeout=60) as response:
            print(json.load(response)["room_id"])
        return 0
    except HTTPError as error:
        try:
            message = json.load(error).get("error")
        except (ValueError, AttributeError):
            message = None
        print(f"Import failed (HTTP {error.code}): {message or error.reason}", file=sys.stderr)
    except (OSError, ValueError, KeyError, URLError) as error:
        print(f"Import failed: {error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
