# Gift Card Product Type (example)

Custom `product_type` extension scaffold.

## Manifest

See `neostore.extension.json`.

## Validate fields (conceptual)

```js
module.exports = {
  type: 'product_type',
  id: 'example.product.giftcard',
  productType: 'GiftCard',
  validateFields(fields) {
    if (!fields.region) return { ok: false, errors: ['region required'] };
    return { ok: true };
  },
};
```

Install via Extension Manager using a registry package (checksum + optional signature).  
Do not modify NeoStore Core.
