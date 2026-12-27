"""Parse the Supabase migrations with libpg_query to catch SQL syntax errors."""
from pathlib import Path
import sys

try:
    import pglast
except ImportError:
    print("pglast is not installed. Run: pip install pglast")
    sys.exit(1)

root = Path(__file__).resolve().parent.parent
failed = False
for path in sorted((root / "supabase" / "migrations").glob("*.sql")):
    try:
        pglast.parse_sql(path.read_text(encoding="utf-8"))
        print(f"OK   {path.relative_to(root)}")
    except Exception as error:  # noqa: BLE001 - print the parser error
        failed = True
        print(f"FAIL {path.relative_to(root)}: {error}")

sys.exit(1 if failed else 0)
