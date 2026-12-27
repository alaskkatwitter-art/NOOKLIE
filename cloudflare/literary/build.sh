set -eu
esbuild client.js --minify --outfile=/tmp/lit-client.txt
cp /tmp/lit-client.txt client.txt
trap 'rm -f client.txt' EXIT
esbuild worker.js --bundle --minify --format=esm --external:./origin.js --loader:.txt=text --outfile=/tmp/lit.mjs
