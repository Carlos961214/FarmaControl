-- FarmaControl · el saldo que queda anotado en cada movimiento es el real del lote al guardarlo,
-- aunque dos personas estén moviendo el mismo lote a la vez.
-- Ejecutar DESPUÉS de publicar el servidor que descuenta el lote antes de anotar la venta.
CREATE FUNCTION movimiento_saldo_real() RETURNS trigger AS $$
BEGIN
  SELECT cantidad INTO NEW.saldo_lote FROM lote WHERE id = NEW.lote_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER movimiento_saldo BEFORE INSERT ON movimiento
  FOR EACH ROW EXECUTE FUNCTION movimiento_saldo_real();
