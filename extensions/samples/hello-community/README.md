# Hello Community Plugin

Sample package for **Platform → Plugins → Upload ZIP**.

Zip this folder:

```bash
cd extensions/samples/hello-community
zip -r ../hello-community.zip .
```

Then upload `hello-community.zip` in the admin UI.

Community packages register metadata and settings; untrusted JavaScript is not executed in the API process. See [EXTENSION-DEVELOPERS.md](../../../docs/EXTENSION-DEVELOPERS.md).
