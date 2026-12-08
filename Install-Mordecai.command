#!/bin/bash
# Mac: double-click to set up your own copy of Mordecai in your organization's Microsoft 365. See INSTALL.md.
cd "$(dirname "$0")" && bash scripts/install/install-mac.sh
echo
read -r -p "Press Return to close this window. " _
