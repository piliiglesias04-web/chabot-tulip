// Mapeo entre las columnas del Excel (Renault PIM) y la tabla SQL "vehiculos".
export const COLUMNAS = [
  ['Cantidad de Vehiculos', 'cantidad', 'integer'],
  ['Compte commercial', 'cuenta_comercial', 'text'],
  ['Compte destinataire', 'cuenta_destinataria', 'text'],
  ['País', 'pais', 'text'],
  ['Numero de chassis (VIN)', 'vin', 'text'],
  ['Modele', 'modelo', 'text'],
  ['Version', 'version', 'text'],
  ['Pays fiche gamme (PFG)', 'pfg', 'text'],
  ['Ordre commercial', 'orden_comercial', 'text'],
  ['Couleur caisse (mno)', 'color_mno', 'text'],
  ['Couleur caisse (critère)', 'color_criterio', 'text'],
  ['Options', 'opciones', 'text'],
  ['Option sellerie', 'tapizado', 'text'],
  ['Date prodem', 'fecha_lanzamiento', 'date'],
  ['Date TCM previsionnelle (ASL)', 'fecha_prevision_fabricacion', 'date'],
  ['Date TCM', 'fecha_fabricacion', 'date'],
  ['Date MADC', 'fecha_disponibilidad_comercial', 'date'],
  ['Date facturation centrale', 'fecha_facturacion', 'date'],
  ['Date expedition Administrative (G80)', 'fecha_despacho', 'date'],
  ['Date sortie CLE', 'fecha_salida_cle', 'date'],
  ['Date MADA', 'fecha_llegada_pais', 'date'],
  ['Date livraison', 'fecha_patentamiento', 'date'],
  ['Ident (PJI)', 'ident_pji', 'text'],
  ['Numero Moteur', 'numero_motor', 'text'],
];

export const TABLA = 'vehiculos';

export function ddl() {
  const cols = COLUMNAS.map(([, n, t]) => `  ${n} ${t}`).join(',\n');
  return `create table if not exists ${TABLA} (\n${cols}\n);`;
}

// Descripción que ve el modelo (en el prompt) de cada columna.
export const DESCRIPCION = {
  cantidad: 'siempre 1 (un vehículo por fila). Para contar autos usar COUNT(*)',
  cuenta_comercial: 'código de cuenta comercial',
  cuenta_destinataria: 'código de cuenta destinataria',
  pais: 'país de destino (texto en español: Uruguay, Perú, Ecuador, Venezuela, Chile, Bolivia, Paraguay, República Dominicana, etc.)',
  vin: 'número de chasis (17 caracteres)',
  modelo: 'código de modelo (ej. M79, BB1, JM1)',
  version: 'versión del modelo',
  pfg: 'país ficha gama (código)',
  orden_comercial: 'orden comercial',
  color_mno: 'color de carrocería (código mno)',
  color_criterio: 'color de carrocería (código criterio)',
  opciones: 'opciones del vehículo, códigos separados por espacio',
  tapizado: 'opción de tapizado',
  fecha_lanzamiento: 'fecha de lanzamiento (prodem)',
  fecha_prevision_fabricacion: 'previsión de fabricación',
  fecha_fabricacion: 'fecha de fabricación',
  fecha_disponibilidad_comercial: 'fecha de disponibilidad comercial',
  fecha_facturacion: 'fecha de facturación',
  fecha_despacho: 'fecha de despacho / expedición',
  fecha_salida_cle: 'fecha de salida CLE',
  fecha_llegada_pais: 'fecha en que el vehículo llega al país',
  fecha_patentamiento: 'fecha de patentamiento (entrega)',
  ident_pji: 'identificador PJI',
  numero_motor: 'número de motor',
};
