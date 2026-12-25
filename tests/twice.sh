# Runs a browser test, and once more if it fails: a slow machine can make a test stumble over its own timing.
# A test that needs the second try leaves a warning on the run, so that it gets repaired. One that fails twice has failed.
node "$1" && exit
echo "::warning title=Unsteady test::$1 failed the first time${BROWSER:+ in $BROWSER}. The reason is in the log."
node "$1"
