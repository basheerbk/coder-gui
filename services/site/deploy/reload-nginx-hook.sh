#!/bin/bash
# /etc/letsencrypt/renewal-hooks/deploy/tinkerbit-site.sh: nginx reads a renewed certificate only after a reload.
nginx -t 2>/dev/null && systemctl reload nginx
