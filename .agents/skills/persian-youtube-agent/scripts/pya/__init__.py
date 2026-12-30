"""Local Ultimate Channel Agent with opt-in read-only YouTube analytics."""
VERSION = "2.7.0"
# The dashboard can read the existing worker ledger without restarting it.
WORKER_COMPATIBLE = ("1.19.0", *(f"1.{minor}.0" for minor in range(25,115)), "2.0.0", "2.1.0", "2.1.1", "2.2.0", "2.3.0", "2.4.0", "2.5.0", "2.6.0", VERSION)
