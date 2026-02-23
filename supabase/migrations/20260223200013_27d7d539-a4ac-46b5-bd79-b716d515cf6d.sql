
-- Fix all opening_balance values to match previous day's closing_cash_in_hand
-- This cascades: changing opening changes closing_balance and closing_cash_in_hand too
DO $$
DECLARE
  rec RECORD;
  prev_closing_cash numeric := NULL;
  new_opening numeric;
  new_closing numeric;
  new_cash_in_hand numeric;
BEGIN
  FOR rec IN
    SELECT id, entry_date, opening_balance, total_received, total_payment, total_advance,
           closing_balance, closing_cash_in_hand
    FROM fund_flow_entries
    ORDER BY entry_date ASC
  LOOP
    IF prev_closing_cash IS NOT NULL THEN
      new_opening := prev_closing_cash;
    ELSE
      -- First entry ever: keep its opening as-is
      new_opening := rec.opening_balance;
    END IF;

    new_closing := new_opening + rec.total_received - rec.total_payment;
    new_cash_in_hand := new_closing - rec.total_advance;

    -- Only update if values changed
    IF new_opening != rec.opening_balance OR new_closing != rec.closing_balance OR new_cash_in_hand != rec.closing_cash_in_hand THEN
      UPDATE fund_flow_entries
      SET opening_balance = new_opening,
          closing_balance = new_closing,
          closing_cash_in_hand = new_cash_in_hand
      WHERE id = rec.id;
    END IF;

    prev_closing_cash := new_cash_in_hand;
  END LOOP;
END $$;
