# An old address is not a product

Status: accepted, December 28, 2026. Follows [ADR 0114](0114-every-product-chases-its-next-stage.md).

The Site watch finds every live address, and each got a stage. Some are a second name of a product that has moved: they took places in the list, and could never climb.

- **An address that sends a visitor, or names as its canonical address, another front page of the same repository has no stage.** It is left out of `site-health.json`.
- **It stays watched.** A fault of it still goes to the fixer.
- **Nothing is listed by hand**, so the next rename is handled by itself.

## Consequences

- A redirect to a product of another repository is not taken for a rename: that is more likely a fault.

The Site watch also asks nothing of an old address for search engines: it is not the address people should find.
