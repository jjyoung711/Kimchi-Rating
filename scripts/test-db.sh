#!/usr/bin/env bash
# Runs the permission (RLS) checks on a THROWAWAY local PostgreSQL database.
# Never point this at your real Supabase project.
#   DB=kimchi_rls_test npm run test:db
set -euo pipefail
DB="${DB:-kimchi_rls_test}"
dropdb --if-exists "$DB"
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/local_auth_shim.sql -f supabase/schema.sql -f supabase/tests/rls_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR|ALL RLS"
