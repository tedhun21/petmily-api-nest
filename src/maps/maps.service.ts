import { HttpService } from '@nestjs/axios';
import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);

  private readonly headers = null;
  private readonly NaverAPI = 'https://maps.apigw.ntruss.com';
  constructor(private readonly httpService: HttpService) {
    this.headers = {
      'X-NCP-APIGW-API-KEY-ID': `${process.env.NAVER_MAPS_CLIENT_ID}`,
      'X-NCP-APIGW-API-KEY': `${process.env.NAVER_MAPS_CLIENT_SECRET}`,
    };
  }
  async getGeocode(query) {
    const { location } = query;
    const NaverMapsGeoUrl = '/map-geocode/v2/geocode';

    try {
      const { data } = await firstValueFrom(
        this.httpService.get(
          `${this.NaverAPI}${NaverMapsGeoUrl}?query=${location}`,
          {
            headers: this.headers,
          },
        ),
      );

      return data;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async getStaticMaps(query, res) {
    const { latitude, longitude } = query;

    const NaverMapsStaticUrl = '/map-static/v2/raster';

    const markers = `type:n|size:tiny|color:0x029DFF|pos:${longitude}%20${latitude}`;

    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.NaverAPI}${NaverMapsStaticUrl}?w=500&h=200&center=${longitude},${latitude}&level=16&markers=${markers}`,
          { headers: this.headers, responseType: 'arraybuffer' }, // responseType을 arraybuffer로 설정
        ),
      );

      // Check if response data is valid
      if (response && response.data) {
        // Content-Type과 Content-Length 설정
        res.set('Content-Type', 'image/jpg,jpeg');
        res.set('Content-Length', response.data.byteLength.toString());

        // Send the binary image data
        res.send(Buffer.from(response.data)); // Buffer로 변환하여 전송
      } else {
        res.status(404).send('Image not found.');
      }
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }
}
