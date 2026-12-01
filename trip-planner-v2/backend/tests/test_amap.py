"""高德 POI 解析测试。"""

from app.services.amap import _parse_attraction, _parse_hotel, _parse_restaurant


def test_parse_hotel_fields():
    poi = {
        "id": "B0FFHOTEL",
        "name": "上海外滩酒店",
        "address": "中山东一路1号",
        "location": "121.490000,31.240000",
        "type": "住宿服务;宾馆酒店;五星级宾馆",
        "biz_ext": {"rating": "4.6", "cost": ""},
    }

    hotel = _parse_hotel(poi)

    assert hotel is not None
    assert hotel.poi_id == "B0FFHOTEL"
    assert hotel.name == "上海外滩酒店"
    assert hotel.address == "中山东一路1号"
    assert hotel.lng == 121.49
    assert hotel.lat == 31.24
    assert hotel.hotel_type == "宾馆酒店"
    assert hotel.rating == 4.6
    assert hotel.estimated_cost == 0


def test_parse_hotel_rejects_missing_fields():
    assert _parse_hotel({"id": "h1", "name": "酒店", "location": []}) is None
    assert _parse_hotel({"id": "", "name": "酒店", "location": "121.49,31.24"}) is None
    assert _parse_hotel({"id": "h1", "name": "", "location": "121.49,31.24"}) is None


def test_parse_restaurant_fields():
    poi = {
        "id": "B0FFRESTAURANT",
        "name": "本帮菜馆",
        "address": "南京东路100号",
        "location": "121.480000,31.230000",
        "type": "餐饮服务;中餐厅;本帮菜",
        "tag": "红烧肉;油爆虾",
        "biz_ext": {"cost": "120.0", "rating": "4.7"},
    }

    restaurant = _parse_restaurant(poi)

    assert restaurant is not None
    assert restaurant.poi_id == "B0FFRESTAURANT"
    assert restaurant.name == "本帮菜馆"
    assert restaurant.address == "南京东路100号"
    assert restaurant.lng == 121.48
    assert restaurant.lat == 31.23
    assert restaurant.category == "中餐厅"
    assert restaurant.cost == 120
    assert restaurant.rating == 4.7
    assert restaurant.tag == "红烧肉;油爆虾"


def test_parse_restaurant_keeps_missing_price_and_rating_empty():
    poi = {
        "id": "r1",
        "name": "小馆",
        "address": "某路",
        "location": "121.48,31.23",
        "type": "餐饮服务;中餐厅",
        "biz_ext": {"cost": [], "rating": ""},
    }

    restaurant = _parse_restaurant(poi)

    assert restaurant is not None
    assert restaurant.cost is None
    assert restaurant.rating is None
    assert restaurant.tag is None


def test_parse_attraction_fields():
    poi = {
        "id": "p1",
        "name": "故宫博物院",
        "address": "景山前街4号",
        "location": "116.397026,39.918058",
        "type": "风景名胜;博物馆;国家级景点",
        "tag": "中轴线;皇家宫殿",
        "biz_ext": {"cost": "60"},
    }

    attraction = _parse_attraction(poi)

    assert attraction is not None
    assert attraction.poi_id == "p1"
    assert attraction.ticket_price == 60
    assert attraction.category == "风景名胜"
    assert attraction.highlight == "中轴线"
    assert attraction.duration_minutes == 120
