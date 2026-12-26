set -eu
cd "$(dirname "$0")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
esbuild client.jsx --bundle --minify --jsx=automatic --jsx-import-source=preact --alias:react=preact/compat --alias:@/lib/books/import-chapter=./docx.js --external:pdfjs-dist --external:jspdf --external:mammoth --external:dompurify --format=esm --outfile="$out/app.js"
sed -i 's|/planos/temas/|/nookbusiness/temas/|g' "$out/app.js"
cat base.css ../../app/planos/plans.css > "$out/app.css"
for type in js css; do
 echo "export const $type='$(gzip -n9c "$out/app.$type"|base64 -w0)'"
done >"$out/assets.mjs"
cp worker.mjs "$out/"
esbuild "$out/worker.mjs" --bundle --format=esm --outfile=/tmp/business.mjs
