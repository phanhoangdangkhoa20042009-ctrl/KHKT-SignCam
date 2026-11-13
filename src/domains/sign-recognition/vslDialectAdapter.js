/**
 * Vietnamese Sign Language (VSL) Regional Dialect Adapter
 * 
 * Bộ chuyển đổi & Thích ứng Ngữ vực Phương ngữ Thủ ngữ Bắc - Trung - Nam
 * Cơ sở ngôn ngữ học & văn hóa:
 * - VSL có 3 vùng phương ngữ chính với biến thể từ vựng độc lập:
 *   + Miền Bắc (Hà Nội, Hải Phòng): Ảnh hưởng bởi trường Xã Đàn, cử chỉ gọn, kết hợp vị trí mặt/cằm
 *   + Miền Trung (Huế, Đà Nẵng): Biến thể từ vựng độc lập, đặc trưng vùng miền
 *   + Miền Nam (TP.HCM, Đồng Nai, Cần Thơ): Ảnh hưởng bởi trường Lái Thiêu / CED, cử chỉ rộng, linh hoạt
 * 
 * Chức năng:
 * - Chuẩn hóa biến thể phương ngữ địa phương về mã Token Ngữ nghĩa Chung (Canonical Semantic Gloss)
 * - Cho phép người điếc miền Nam hoặc miền Trung sử dụng hệ thống được huấn luyện ở miền khác mà không giảm độ chính xác
 * - Hỗ trợ dịch chuyển đổi song phương ngữ (Inter-Dialectal Translation)
 */

export const DialectRegions = {
  NORTH: 'NORTH',     // Miền Bắc (Hà Nội)
  CENTRAL: 'CENTRAL', // Miền Trung (Đà Nẵng / Huế)
  SOUTH: 'SOUTH'      // Miền Nam (TP. Hồ Chí Minh)
};

export const VSL_DIALECT_DICTIONARY = [
  {
    conceptId: 'me',
    canonicalGloss: 'me',
    vietnameseText: 'mẹ',
    spokenText: 'Mẹ ơi',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'me_bac',
        name: 'Mẹ (Bắc)',
        location: 'CHIN',
        handshape: 'OPEN_5',
        description: 'Bàn tay mở chạm nhẹ cằm hoặc khóe miệng'
      },
      [DialectRegions.CENTRAL]: {
        token: 'me_trung',
        name: 'Mẹ (Trung)',
        location: 'CHEST',
        handshape: 'FLAT_B',
        description: 'Bàn tay khép chạm nhẹ ngực trên'
      },
      [DialectRegions.SOUTH]: {
        token: 'me_nam',
        name: 'Mẹ (Nam)',
        location: 'BACK_OF_HAND',
        handshape: 'FLAT_B',
        description: 'Bàn tay mở vuốt nhẹ mu bàn tay kia'
      }
    }
  },
  {
    conceptId: 'bo',
    canonicalGloss: 'bo',
    vietnameseText: 'bố',
    spokenText: 'Bố ơi',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'bo_bac',
        name: 'Bố (Bắc)',
        location: 'UPPER_LIP',
        handshape: 'INDEX_1',
        description: 'Ngón trỏ miết ngang môi trên mô phỏng ria mép'
      },
      [DialectRegions.CENTRAL]: {
        token: 'bo_trung',
        name: 'Bố (Trung)',
        location: 'TEMPLE',
        handshape: 'INDEX_1',
        description: 'Ngón tay trỏ chạm thái dương rồi đưa ra trước'
      },
      [DialectRegions.SOUTH]: {
        token: 'bo_nam',
        name: 'Ba / Bố (Nam)',
        location: 'CHEST',
        handshape: 'FIST_A',
        description: 'Bàn tay nắm đấm chạm nhẹ ngực trái'
      }
    }
  },
  {
    conceptId: 'cam_on',
    canonicalGloss: 'cam_on',
    vietnameseText: 'cảm ơn',
    spokenText: 'Xin cảm ơn bạn',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'cam_on_bac',
        name: 'Cảm ơn (Bắc)',
        location: 'CHIN',
        handshape: 'FLAT_B',
        description: 'Tay chạm cằm đưa thẳng ra trước'
      },
      [DialectRegions.CENTRAL]: {
        token: 'cam_on_trung',
        name: 'Cảm ơn (Trung)',
        location: 'CHEST',
        handshape: 'FLAT_B',
        description: 'Hai tay đặt ngang ngực cúi nhẹ đầu'
      },
      [DialectRegions.SOUTH]: {
        token: 'cam_on_nam',
        name: 'Cảm ơn (Nam)',
        location: 'SPACE',
        handshape: 'OPEN_5',
        description: 'Hai lòng bàn tay hướng đối phương chắp nhẹ'
      }
    }
  },
  {
    conceptId: 'ban',
    canonicalGloss: 'ban',
    vietnameseText: 'bạn bè',
    spokenText: 'Bạn bè thân thiết',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'ban_bac',
        name: 'Bạn bè (Bắc)',
        location: 'SPACE',
        handshape: 'HOOK_INDEX',
        description: 'Hai ngón trỏ móc ngoéo vào nhau'
      },
      [DialectRegions.CENTRAL]: {
        token: 'ban_trung',
        name: 'Bạn bè (Trung)',
        location: 'WRIST',
        handshape: 'GRASP',
        description: 'Hai bàn tay úp nắm nhẹ cổ tay đối diện'
      },
      [DialectRegions.SOUTH]: {
        token: 'ban_nam',
        name: 'Bạn bè (Nam)',
        location: 'SPACE',
        handshape: 'OPEN_5',
        description: 'Hai bàn tay mở vỗ nhẹ vào nhau'
      }
    }
  },
  {
    conceptId: 'dong_y',
    canonicalGloss: 'dong_y',
    vietnameseText: 'đồng ý',
    spokenText: 'Tôi đồng ý',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'dong_y_bac',
        name: 'Đồng ý (Bắc)',
        location: 'SPACE',
        handshape: 'THUMB_UP',
        description: 'Ngón tay cái giơ lên dứt khoát'
      },
      [DialectRegions.CENTRAL]: {
        token: 'dong_y_trung',
        name: 'Đồng ý (Trung)',
        location: 'SPACE',
        handshape: 'FLAT_B',
        description: 'Hai bàn tay mở hạ xuống dứt khoát'
      },
      [DialectRegions.SOUTH]: {
        token: 'dong_y_nam',
        name: 'Đồng ý (Nam)',
        location: 'SPACE',
        handshape: 'OK_SIGN',
        description: 'Ngón trỏ và ngón cái tạo vòng tròn ký hiệu OK'
      }
    }
  },
  {
    conceptId: 'khong_dong_y',
    canonicalGloss: 'khong_dong_y',
    vietnameseText: 'không đồng ý',
    spokenText: 'Tôi không đồng ý',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'khong_dong_y_bac',
        name: 'Không đồng ý (Bắc)',
        location: 'SPACE',
        handshape: 'INDEX_1',
        description: 'Ngón trỏ lắc ngang trước ngực'
      },
      [DialectRegions.CENTRAL]: {
        token: 'khong_dong_y_trung',
        name: 'Không đồng ý (Trung)',
        location: 'SPACE',
        handshape: 'OPEN_5',
        description: 'Bàn tay mở đẩy mạnh về phía trước'
      },
      [DialectRegions.SOUTH]: {
        token: 'khong_dong_y_nam',
        name: 'Không đồng ý (Nam)',
        location: 'SPACE',
        handshape: 'CROSS_ARMS',
        description: 'Hai tay bắt chéo trước ngực rồi mở bung ra'
      }
    }
  },
  {
    conceptId: 'uong_nuoc',
    canonicalGloss: 'uong',
    vietnameseText: 'uống nước',
    spokenText: 'Tôi muốn uống nước',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'uong_bac',
        name: 'Uống (Bắc)',
        location: 'MOUTH',
        handshape: 'CUP_C',
        description: 'Bàn tay khum hình chữ C đưa lên miệng'
      },
      [DialectRegions.CENTRAL]: {
        token: 'uong_trung',
        name: 'Uống (Trung)',
        location: 'MOUTH',
        handshape: 'THUMB_TILT',
        description: 'Ngón cái chỉ vào miệng nghiêng đầu'
      },
      [DialectRegions.SOUTH]: {
        token: 'uong_nam',
        name: 'Uống (Nam)',
        location: 'MOUTH',
        handshape: 'PINCH_O',
        description: 'Bàn tay chụm ngón đưa lên môi'
      }
    }
  },
  {
    conceptId: 'an_com',
    canonicalGloss: 'an',
    vietnameseText: 'ăn cơm',
    spokenText: 'Tôi muốn ăn cơm',
    variants: {
      [DialectRegions.NORTH]: {
        token: 'an_bac',
        name: 'Ăn (Bắc)',
        location: 'MOUTH',
        handshape: 'PINCH_CHOPSTICKS',
        description: 'Hai ngón tay kẹp mô phỏng gắp thức ăn vào miệng'
      },
      [DialectRegions.CENTRAL]: {
        token: 'an_trung',
        name: 'Ăn (Trung)',
        location: 'MOUTH',
        handshape: 'FLAT_O',
        description: 'Các đầu ngón tay chụm vẫy nhẹ trước miệng'
      },
      [DialectRegions.SOUTH]: {
        token: 'an_nam',
        name: 'Ăn (Nam)',
        location: 'MOUTH',
        handshape: 'FLAT_B',
        description: 'Lòng bàn tay ngửa đưa nhẹ về phía miệng'
      }
    }
  }
];

export class VslDialectAdapter {
  constructor(defaultRegion = DialectRegions.NORTH) {
    this.currentRegion = defaultRegion;

    // Bảng tra nhanh: Local Token -> Canonical Gloss Token
    this._tokenToCanonicalMap = new Map();
    // Bảng tra nhanh: Concept ID -> Dictionary Entry
    this._conceptMap = new Map();

    this._buildLookupTables();
  }

  _buildLookupTables() {
    for (const entry of VSL_DIALECT_DICTIONARY) {
      this._conceptMap.set(entry.conceptId, entry);
      this._tokenToCanonicalMap.set(entry.canonicalGloss, entry.canonicalGloss);

      for (const [region, variant] of Object.entries(entry.variants)) {
        this._tokenToCanonicalMap.set(variant.token, entry.canonicalGloss);
      }
    }
  }

  setRegion(region) {
    if (Object.values(DialectRegions).includes(region)) {
      this.currentRegion = region;
    }
  }

  getRegion() {
    return this.currentRegion;
  }

  /**
   * Ánh xạ từ một token phương ngữ địa phương về mã Token Ngữ nghĩa Chuẩn
   * @param {string} token - Mã token đầu vào (ví dụ 'me_nam' hoặc 'me_bac' hoặc 'me')
   * @returns {string} Mã token ngữ nghĩa chuẩn (ví dụ 'me')
   */
  resolveCanonicalToken(token) {
    if (!token) return token;
    const clean = token.toLowerCase().trim();
    return this._tokenToCanonicalMap.get(clean) || clean;
  }

  /**
   * Lấy thông tin biến thể phương ngữ của một khái niệm
   * @param {string} conceptIdOrGloss - Mã khái niệm (ví dụ 'me', 'bo')
   * @param {string} [targetRegion] - Vùng phương ngữ (mặc định là vùng hiện tại)
   * @returns {Object|null}
   */
  getVariantInfo(conceptIdOrGloss, targetRegion = null) {
    const region = targetRegion || this.currentRegion;
    const canonical = this.resolveCanonicalToken(conceptIdOrGloss);

    for (const entry of VSL_DIALECT_DICTIONARY) {
      if (entry.conceptId === canonical || entry.canonicalGloss === canonical) {
        return entry.variants[region] || null;
      }
    }
    return null;
  }

  /**
   * Chuyển dịch một chuỗi token từ phương ngữ nguồn sang phương ngữ đích
   * @param {string[]} tokens - Danh sách tokens
   * @param {string} sourceRegion - Phương ngữ nguồn
   * @param {string} targetRegion - Phương ngữ đích
   * @returns {string[]} Danh sách tokens tương ứng ở phương ngữ đích
   */
  translateCrossDialect(tokens, sourceRegion, targetRegion) {
    if (!Array.isArray(tokens)) return [];
    if (sourceRegion === targetRegion) return [...tokens];

    return tokens.map(token => {
      const canonical = this.resolveCanonicalToken(token);
      for (const entry of VSL_DIALECT_DICTIONARY) {
        if (entry.conceptId === canonical || entry.canonicalGloss === canonical) {
          const targetVariant = entry.variants[targetRegion];
          if (targetVariant) {
            return targetVariant.token;
          }
        }
      }
      return token;
    });
  }

  /**
   * Kiểm tra xem 2 token có phải là biến thể phương ngữ cùng biểu thị một ý nghĩa không
   * @param {string} tokenA
   * @param {string} tokenB
   * @returns {boolean}
   */
  isEquivalentVariant(tokenA, tokenB) {
    if (!tokenA || !tokenB) return false;
    const canA = this.resolveCanonicalToken(tokenA);
    const canB = this.resolveCanonicalToken(tokenB);
    return canA === canB;
  }
}
