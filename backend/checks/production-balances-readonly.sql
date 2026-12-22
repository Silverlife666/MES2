with b as (
 select order_id,sum(n) made from (select order_id,produced::bigint n from mes2_test.bobina_entries union all select order_id,delta::bigint from mes2_test.bobina_corrections) q group by order_id
), p as (
 select order_id,sum(packed) packed,sum(shortage) shortage from (
 select order_id,coalesce((data->>'packed')::bigint,0) packed,coalesce((data->>'shortage')::bigint,0) shortage from mes2_test.packing_entries
 union all select order_id,case when data->>'field'='packed' then (data->>'delta')::bigint else 0 end,case when data->>'field'='shortage' then (data->>'delta')::bigint else 0 end from mes2_test.packing_corrections
 ) q group by order_id
), g as (
 select order_id,sum(n) glued from (
 select order_id,coalesce((data->>'produced')::bigint,0) n from mes2_test.glue_entries where coalesce((data->>'wip')::boolean,true)
 union all select order_id,(data->>'delta')::bigint from mes2_test.glue_corrections where data->>'field'='produced'
 ) q group by order_id
)
select count(*) orders_with_activity,count(*) filter(where coalesce(b.made,0)<coalesce(p.packed,0)+coalesce(p.shortage,0)) negative_wip1,
 count(*) filter(where coalesce(p.packed,0)<coalesce(g.glued,0)) negative_wip2
from (select order_id from b union select order_id from p union select order_id from g) ids left join b using(order_id) left join p using(order_id) left join g using(order_id);
