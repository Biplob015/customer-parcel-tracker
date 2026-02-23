-- Fix: next day's opening should come from previous day's closing_balance (NOT closing_cash_in_hand)
-- This prevents advance from being double-subtracted in the chain
DO $$
DECLARE
  rec RECORD;
  prev_closing numeric := NULL;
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
    IF prev_closing IS NOT NULL THEN
      new_opening := prev_closing;
    ELSE
      new_opening := rec.opening_balance;
    END IF;

    new_closing := new_opening + rec.total_received - rec.total_payment;
    new_cash_in_hand := new_closing - rec.total_advance;

    IF new_opening != rec.opening_balance OR new_closing != rec.closing_balance OR new_cash_in_hand != rec.closing_cash_in_hand THEN
      UPDATE fund_flow_entries
      SET opening_balance = new_opening,
          closing_balance = new_closing,
          closing_cash_in_hand = new_cash_in_hand
      WHERE id = rec.id;
    END IF;

    -- KEY FIX: use closing_balance for next day's opening, NOT cash_in_hand
    prev_closing := new_closing;
  END LOOP;
END $$;