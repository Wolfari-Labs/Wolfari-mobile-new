/** Sample itineraries, the same six as on the web: pins checked by hand, one list of stops per day. */
type Stop = readonly [place: string, latitude: number, longitude: number, activityType: string, title: string];
type Sample = { title: string; route: string; days: readonly (readonly Stop[])[] };

const samples = {
  hagiang: {
    title: "Hà Giang 4 ngày bằng xe máy",
    route: "Hà Giang → Quản Bạ → Đồng Văn → Mã Pí Lèng → Mèo Vạc",
    days: [
      [
        ["Cột mốc số 0 Hà Giang", 22.827356, 104.984337, "OTHER", "Khởi hành từ cột mốc số 0 Hà Giang"],
        ["Cổng trời Quản Bạ", 23.049309, 104.99292, "SIGHTSEEING", "Ngắm thung lũng từ Cổng trời Quản Bạ"],
      ],
      [
        ["Dinh thự họ Vương", 23.2838, 105.2683, "CULTURE", "Tham quan dinh thự họ Vương"],
        ["Phố cổ Đồng Văn", 23.28018, 105.359589, "WALKING", "Dạo phố cổ Đồng Văn"],
      ],
      [
        ["Đèo Mã Pí Lèng", 23.2386, 105.4136, "SIGHTSEEING", "Dừng ngắm sông Nho Quế từ đèo Mã Pí Lèng"],
      ],
      [
        ["Thị trấn Mèo Vạc", 23.16345, 105.408554, "FOOD", "Ăn sáng và khám phá thị trấn Mèo Vạc"],
      ],
    ],
  },
  northern: {
    title: "Hà Nội – Ninh Bình 3 ngày",
    route: "Hà Nội → Tràng An → Tam Cốc → Hang Múa",
    days: [
      [
        ["Hồ Hoàn Kiếm", 21.0288, 105.8525, "WALKING", "Đi bộ quanh hồ Hoàn Kiếm"],
        ["Phố cổ Hà Nội", 21.0341, 105.8501, "FOOD", "Khám phá ẩm thực phố cổ Hà Nội"],
      ],
      [
        ["Tràng An", 20.2546, 105.8946, "OUTDOOR", "Đi thuyền qua các hang ở Tràng An"],
      ],
      [
        ["Tam Cốc", 20.2154, 105.9375, "OUTDOOR", "Đi đò trên sông Ngô Đồng ở Tam Cốc"],
        ["Hang Múa", 20.2297, 105.9327, "HIKING", "Leo lên điểm ngắm cảnh Hang Múa"],
      ],
    ],
  },
  central: {
    title: "Đà Nẵng – Hội An – Huế 5 ngày",
    route: "Đà Nẵng → Bà Nà → Hội An → Huế",
    days: [
      [
        ["Bãi biển Mỹ Khê", 16.075625, 108.246878, "WALKING", "Đi dạo trên bãi biển Mỹ Khê"],
        ["Cầu Rồng", 16.061168, 108.227897, "SIGHTSEEING", "Ngắm Cầu Rồng khi lên đèn"],
      ],
      [
        ["Bà Nà Hills", 15.995857, 107.989071, "SIGHTSEEING", "Đi cáp treo lên Bà Nà Hills"],
      ],
      [
        ["Phố cổ Hội An", 15.877129, 108.328663, "WALKING", "Dạo phố cổ Hội An bên sông Hoài"],
      ],
      [
        ["Đại Nội Huế", 16.469833, 107.577255, "CULTURE", "Tham quan Đại Nội Huế"],
      ],
      [
        ["Chùa Thiên Mụ", 16.453142, 107.544746, "TEMPLE", "Ghé chùa Thiên Mụ bên sông Hương"],
      ],
    ],
  },
  halong: {
    title: "Hạ Long 2 ngày trên du thuyền",
    route: "Hà Nội → Bãi Cháy → Lan Hạ → Hang Sửng Sốt",
    days: [
      [
        ["Nhà hát Lớn Hà Nội", 21.024244, 105.857651, "OTHER", "Gặp nhau tại Nhà hát Lớn Hà Nội"],
        ["Bãi Cháy", 20.965832, 107.034721, "SIGHTSEEING", "Ghé Bãi Cháy trước khi lên tàu"],
      ],
      [
        ["Vịnh Lan Hạ", 20.762, 107.089, "SIGHTSEEING", "Ngắm bình minh trên vịnh Lan Hạ"],
        ["Hang Sửng Sốt", 20.844219, 107.091072, "SIGHTSEEING", "Tham quan Hang Sửng Sốt"],
      ],
    ],
  },
  dalat: {
    title: "Đà Lạt chậm rãi 3 ngày",
    route: "Hồ Xuân Hương → Langbiang → Đồi chè Cầu Đất",
    days: [
      [
        ["Hồ Xuân Hương", 11.9416, 108.4419, "WALKING", "Dạo bộ bên hồ Xuân Hương"],
        ["Chợ Đà Lạt", 11.9429, 108.4372, "FOOD", "Ăn tối ở chợ Đà Lạt"],
      ],
      [
        ["Đỉnh Langbiang", 12.047222, 108.439987, "SIGHTSEEING", "Ngắm cao nguyên từ đỉnh Langbiang"],
      ],
      [
        ["Đồi chè Cầu Đất", 11.884466, 108.563324, "OUTDOOR", "Đón sáng ở đồi chè Cầu Đất"],
      ],
    ],
  },
  phuquoc: {
    title: "Phú Quốc 4 ngày cho cả nhà",
    route: "Dương Đông → Hòn Thơm → Bãi Sao → Hàm Ninh",
    days: [
      [
        ["Dinh Cậu", 10.21723, 103.957359, "SIGHTSEEING", "Ngắm hoàng hôn ở Dinh Cậu, Dương Đông"],
        ["Chợ đêm Dinh Cậu", 10.216529, 103.959007, "FOOD", "Thử món địa phương ở chợ đêm Dinh Cậu"],
      ],
      [
        ["Hòn Thơm", 9.9536, 104.0179, "SIGHTSEEING", "Đi cáp treo ra Hòn Thơm"],
      ],
      [
        ["Bãi Sao", 10.0558, 104.0377, "SWIMMING", "Tắm biển ở Bãi Sao"],
      ],
      [
        ["Làng chài Hàm Ninh", 10.190104, 104.052025, "CULTURE", "Ghé làng chài Hàm Ninh"],
      ],
    ],
  },
} satisfies Record<string, Sample>;

export type SampleId = keyof typeof samples;
export const sampleIds = Object.keys(samples) as SampleId[];
export const isSampleId = (id: string): id is SampleId => Object.hasOwn(samples, id);
export const sampleTrip = (id: SampleId): Sample => samples[id];
