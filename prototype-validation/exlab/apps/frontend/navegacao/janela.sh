#!/bin/sh
# Display privado por lote, sem acesso à área de trabalho do operador.
exec /usr/bin/xvfb-run -a -s '-screen 0 1600x1100x24 -nolisten tcp' "$HORUS_CHROME" "$@"
