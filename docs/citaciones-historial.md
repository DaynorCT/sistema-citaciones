# Citation history

**Historial** shows active generations by default. Users who can modify generations can use the checkmark (**Activas**) and archive (**Inactivas**) icons to switch lists. Turning off the switch moves a generation straight to **Inactivas**, without a confirmation dialog or deletion. Use the switch in that list and confirm to restore it to **Activas**. The table only offers document actions for active generations.

## List endpoint

`GET /api/v1/citaciones/generaciones` accepts `limit`, `offset`, and an optional `estado` filter:

| `estado` | Result | Required permission |
| --- | --- | --- |
| Omitted, empty, or `ACTIVO` | Active generations | `generaciones:read` |
| `INACTIVO` | Inactive generations | `generaciones:read` and `generaciones:write` |

An unrecognized state returns `400 VALIDATION_ERROR` with reason `invalid_estado_filter`. A user without write permission cannot list inactive generations. The existing status update endpoint is unchanged.
