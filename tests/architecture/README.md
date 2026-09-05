# Architecture tests

These tests make D-ARCH-003/004/005/400 executable. They cruise production packages, the API shell, and fixtures.

Negative fixtures are not product modules. A negative case PASSES when dependency-cruiser reports the named violation:

| Fixture                                  | Expected rule                    |
| ---------------------------------------- | -------------------------------- |
| `fixtures/valid-module`                  | none                             |
| `fixtures/invalid-cross-module`          | `no-cross-module-internals`      |
| `fixtures/invalid-domain-infrastructure` | `no-domain-to-infrastructure`    |
| `fixtures/invalid-domain-framework`      | `no-domain-to-framework`         |
| `fixtures/invalid-domain-provider`       | `no-domain-to-external-provider` |
| `fixtures/invalid-deep-import`           | `no-package-deep-imports`        |
| `fixtures/invalid-legacy-shared`         | `no-canonical-legacy-shared`     |
| `fixtures/invalid-domain-observability`  | `no-domain-to-observability`     |
| `fixtures/invalid-domain-config`         | `no-domain-to-config`            |
