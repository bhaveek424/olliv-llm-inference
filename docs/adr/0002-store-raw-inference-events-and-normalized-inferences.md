# Store Raw Inference Events and Normalized Inferences

We will store append-only `inference_events` alongside one normalized `inferences` row per model call. Raw events preserve the telemetry received from the SDK and allow reprocessing if ingestion rules change, while normalized inference rows keep dashboard queries simple for latency, throughput, tokens, errors, and cancellations.
