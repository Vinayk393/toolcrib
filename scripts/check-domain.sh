#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT HUP INT TERM
javac --release 21 -d "$build_dir" backend/src/main/java/com/toolcrib/Availability.java backend/src/main/java/com/toolcrib/ReservationRules.java backend/src/main/java/com/toolcrib/DatabaseConflicts.java backend/src/test/java/com/toolcrib/DomainChecks.java
java -cp "$build_dir" com.toolcrib.DomainChecks
