function guardarEdicionCuenta(e: React.FormEvent, idCuenta: string) {
    e.preventDefault();
    if (!idCuenta || !editProfNombre.trim()) return;
    const seccionesGestor: SeccionIndice[] = [
      'agenda',
      'pacientes',
      'presupuestos',
      'operativa',
      'clinicas',
    ];
    const next: CuentaAcceso[] = cuentas.map((c) => {
      if (c.id !== idCuenta) return c;
      return {
        ...c,
        nombre: editProfNombre.trim(),
        rol: editProfRol,
        especialidadOrCargo:
          editProfCargo.trim() ||
          (editProfRol === 'GESTOR'
            ? 'Gestion Multiclinica'
            : 'Odontologia'),
        password: editProfPassword,
        clinicasPermitidas: editProfRol === 'GESTOR' ? [] : editProfClinicas,
        seccionesPermitidas:
          editProfRol === 'GESTOR' ? seccionesGestor : editProfSecciones,
      };
    });
    guardarCuentas(next);
    setEditandoCuentaId(null);
  }
