# Example service

The service retries failed requests `3` <!-- docvalue: {"file":"examples/config.json","pointer":"/limits/retries"} -->
times before returning an error.

The timeout in seconds is `30` <!-- docvalue: {"file":"examples/config.json","pointer":"/limits/timeoutSeconds"} -->

The cache is enabled: `true` <!-- docvalue: {"file":"examples/config.json","pointer":"/features/cache"} -->

The default mode is `"standard"` <!-- docvalue: {"file":"examples/config.json","pointer":"/mode"} -->
