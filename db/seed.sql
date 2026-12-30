-- Snapshot ages are relative to the same transaction timestamp.
DO $$
DECLARE
  r record;
  parent integer;
  opened timestamptz;
  first_note text;
  second_note text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    (1, 2, 'Ira Sen', 'OR-4812', 'Stoneware mug', 'MUG-SGE', 1, 'damaged', 'in_review', NULL, NULL),
    (2, 4, 'Dev Kale', 'OR-4830', 'Canvas sneakers', 'SH-WHT-42', 1, 'size_issue', 'open', NULL, NULL),
    (3, 6, 'Nina Shah', 'OR-4799', 'Cotton throw', 'THR-GRY', 1, 'wrong_item', 'approved', 'replacement', NULL),
    (4, 9, 'Ira Sen', 'OR-4812', 'Cork coaster set', 'CST-4', 1, 'changed_mind', 'open', NULL, NULL),
    (5, 12, 'Kavi Das', 'OR-4788', 'Linen shirt', 'LIN-M', 1, 'not_as_described', 'completed', 'refund', 124950),
    (6, 16, 'Noor Roy', 'OR-4771', 'Bento box', 'BOX-BL', 1, 'damaged', 'rejected', NULL, NULL),
    (7, 20, 'Tara Iyer', 'OR-4821', 'Desk mat', 'MAT-OL', 1, 'damaged', 'open', NULL, NULL),
    (8, 24, 'Adi Rao', 'OR-4811', 'Running socks', 'SOC-M', 2, 'size_issue', 'in_review', NULL, NULL),
    (9, 26, 'Maya Lal', 'OR-4801', 'Canvas tote', 'BAG-TN', 1, 'changed_mind', 'approved', 'store_credit', NULL),
    (10, 30, 'Kabir Jain', 'OR-4760', 'Tea infuser', 'INF-SS', 1, 'damaged', 'completed', 'refund', 39900),
    (11, 48, 'Ria Rao', 'OR-6011', 'Pillowcase', 'PIL-BL', 1, 'damaged', 'open', NULL, NULL),
    (12, 60, 'Avi Paul', 'OR-6012', 'Storage tray', 'TRAY-OAK', 1, 'damaged', 'in_review', NULL, NULL),
    (13, 72, 'Meera Shah', 'OR-6013', 'Desk lamp', 'LMP-RD', 1, 'damaged', 'approved', 'refund', 65000),
    (14, 84, 'Aman Roy', 'OR-6014', 'Stoneware mug', 'MUG-SGE', 1, 'wrong_item', 'rejected', NULL, NULL),
    (15, 96, 'Diya Raj', 'OR-6015', 'Day backpack', 'PACK-OL', 1, 'wrong_item', 'completed', 'store_credit', NULL),
    (16, 108, 'Ira Sen', 'OR-6016', 'Water bottle', 'BTL-SS', 1, 'damaged', 'open', NULL, NULL),
    (17, 120, 'Dev Kale', 'OR-6017', 'Zip hoodie', 'HOOD-L', 1, 'damaged', 'in_review', NULL, NULL),
    (18, 132, 'Nina Shah', 'OR-6018', 'Pillowcase', 'PIL-BL', 1, 'damaged', 'approved', 'replacement', NULL),
    (19, 144, 'Ira Sen', 'OR-6019', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'rejected', NULL, NULL),
    (20, 156, 'Kavi Das', 'OR-6020', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'completed', 'refund', 159900),
    (21, 168, 'Noor Roy', 'OR-6021', 'Stoneware mug', 'MUG-SGE', 1, 'wrong_item', 'open', NULL, NULL),
    (22, 180, 'Tara Iyer', 'OR-6022', 'Day backpack', 'PACK-OL', 1, 'wrong_item', 'in_review', NULL, NULL),
    (23, 192, 'Adi Rao', 'OR-6023', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'approved', 'store_credit', NULL),
    (24, 204, 'Maya Lal', 'OR-6024', 'Zip hoodie', 'HOOD-L', 1, 'not_as_described', 'rejected', NULL, NULL),
    (25, 216, 'Kabir Jain', 'OR-6025', 'Pillowcase', 'PIL-BL', 1, 'changed_mind', 'completed', 'replacement', NULL),
    (26, 228, 'Ria Rao', 'OR-6026', 'Storage tray', 'TRAY-OAK', 1, 'wrong_item', 'open', NULL, NULL),
    (27, 240, 'Avi Paul', 'OR-6027', 'Desk lamp', 'LMP-RD', 1, 'wrong_item', 'in_review', NULL, NULL),
    (28, 252, 'Meera Shah', 'OR-6028', 'Stoneware mug', 'MUG-SGE', 1, 'not_as_described', 'approved', 'refund', 89999),
    (29, 264, 'Aman Roy', 'OR-6029', 'Day backpack', 'PACK-OL', 1, 'changed_mind', 'completed', 'store_credit', NULL),
    (30, 276, 'Diya Raj', 'OR-6030', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'open', NULL, NULL),
    (31, 288, 'Ira Sen', 'OR-4812', 'Stoneware mug', 'MUG-SGE', 1, 'damaged', 'completed', 'replacement', NULL),
    (32, 300, 'Dev Kale', 'OR-6032', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'in_review', NULL, NULL),
    (33, 312, 'Nina Shah', 'OR-6033', 'Zip hoodie', 'HOOD-L', 1, 'size_issue', 'open', NULL, NULL),
    (34, 324, 'Ira Sen', 'OR-6034', 'Desk lamp', 'LMP-RD', 1, 'not_as_described', 'in_review', NULL, NULL),
    (35, 336, 'Kavi Das', 'OR-6035', 'Stoneware mug', 'MUG-SGE', 1, 'not_as_described', 'open', NULL, NULL),
    (36, 348, 'Noor Roy', 'OR-6036', 'Day backpack', 'PACK-OL', 1, 'not_as_described', 'in_review', NULL, NULL),
    (37, 360, 'Tara Iyer', 'OR-6037', 'Water bottle', 'BTL-SS', 1, 'not_as_described', 'open', NULL, NULL),
    (38, 372, 'Adi Rao', 'OR-6038', 'Zip hoodie', 'HOOD-L', 1, 'changed_mind', 'in_review', NULL, NULL),
    (39, 384, 'Maya Lal', 'OR-6039', 'Pillowcase', 'PIL-BL', 1, 'changed_mind', 'open', NULL, NULL),
    (40, 396, 'Kabir Jain', 'OR-6040', 'Storage tray', 'TRAY-OAK', 1, 'changed_mind', 'rejected', NULL, NULL)
  ) AS data(n, hours_old, customer, order_no, item, sku, units, reason, status, resolution, paise)
  ORDER BY n LOOP
    opened := now() - make_interval(hours => r.hours_old);
    INSERT INTO requests(customer_name, customer_email, order_number, item_name,
      sku, quantity, reason, status, resolution, refund_paise, created_at, updated_at, version)
    VALUES (r.customer, replace(lower(r.customer),' ','.') || '@example.com', r.order_no,
      r.item, r.sku, r.units, r.reason, r.status, r.resolution, r.paise, opened,
      opened + make_interval(mins => CASE r.status WHEN 'open' THEN 0 WHEN 'in_review' THEN 10 WHEN 'completed' THEN 60 ELSE 30 END),
      CASE r.status WHEN 'open' THEN 1 WHEN 'in_review' THEN 2 WHEN 'completed' THEN 4 ELSE 3 END)
    RETURNING id INTO parent;

    first_note := CASE r.n
      WHEN 1 THEN 'Customer reported a chipped rim on arrival.'
      WHEN 3 THEN 'Customer received a blue throw in place of grey.'
      WHEN 5 THEN 'Customer reported a different fabric composition on the label.'
      WHEN 6 THEN 'Customer reported a cracked lid after extended use.'
      WHEN 8 THEN 'Both pairs are too small.'
      WHEN 9 THEN 'Customer prefers a smaller bag.'
      WHEN 31 THEN 'Replacement dispatched.'
      ELSE CASE WHEN r.n > 10 AND r.n % 2 = 0 THEN
        CASE r.reason WHEN 'damaged' THEN 'Customer supplied a photo of the damage.'
        WHEN 'size_issue' THEN 'Customer checked the size chart.'
        WHEN 'changed_mind' THEN 'Item is still in its original packaging.'
        WHEN 'wrong_item' THEN 'Packing slip matches the order but the product differs.'
        ELSE 'Customer attached a screenshot of the listing.' END
      END END;
    second_note := CASE WHEN r.n = 1 THEN 'Photo received. Outer carton appears intact.'
      WHEN r.n = 5 THEN 'Customer confirmed the order number by email.'
      WHEN r.n > 10 AND r.n % 6 = 0 THEN 'Customer prefers updates by email.' END;
    IF first_note IS NOT NULL THEN
      INSERT INTO notes(request_id,body,created_at) VALUES(parent,first_note,opened + interval '15 minutes');
    END IF;
    IF second_note IS NOT NULL THEN
      INSERT INTO notes(request_id,body,created_at) VALUES(parent,second_note,opened + interval '35 minutes');
    END IF;
  END LOOP;
  IF (SELECT count(*) <> 40 OR count(DISTINCT (status,reason)) <> 25 OR count(refund_paise) <> 5
      FROM requests WHERE removed_at IS NULL) OR (SELECT count(*) FROM notes) <> 29 THEN
    RAISE EXCEPTION 'Unexpected demo distribution';
  END IF;
END $$;
