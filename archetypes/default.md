---
title: {{ replace .File.ContentBaseName "-" " " | title | jsonify }}
description: ""
date: "{{ .Date }}"
# publishDate: "" # Set if publication differs from creation.
# lastmod: "" # Set after a substantive update.
draft: true
---
