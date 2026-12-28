=== DF Optimize ===
Contributors: danishfarooq
Requires at least: 6.0
Tested up to: 6.8
Requires PHP: 8.0
Stable tag: 1.0.0
License: GPLv2 or later

Connects WordPress to the DF Optimize dashboard for site inventory, safe optimization settings, database cleanup, backup snapshots and rollback.

== Installation ==
1. Upload the df-optimize folder to wp-content/plugins, or install the plugin ZIP from WordPress Admin > Plugins > Add New > Upload Plugin.
2. Activate DF Optimize.
3. Add the website in the DF Optimize dashboard and copy the one-time site token.
4. In WordPress Admin > DF Optimize, paste the token and save.
5. Select safe fixes in the dashboard. A settings backup snapshot is created before plugin actions are applied.

== Security ==
Only a SHA-256 hash of the site token is stored. REST actions require an administrator session or the matching site token header.
